// Resolve lazily for modules that are evaluated before the page or in SSR.
let mock;
// The opt-in standalone fixture models transport state. Hosted games use the real site audio.
function developmentRadio() {
  const stations = [
    {id:"synthwave", label:"Interstellar Synth", bpm:96}, {id:"arcade", label:"Pixel Arcade", bpm:132},
    {id:"guofeng", label:"Silk & Circuit", bpm:84}, {id:"lofi", label:"Lo-Fi Drift", bpm:74},
    {id:"boss", label:"Boss Rush", bpm:148},
  ];
  const watchers = new Set();
  let state = {station:"synthwave", track:1, playing:false, volume:0.35, bpm:96, beatStartedAt:null, needsGesture:false};
  function update(patch) {
    state = {...state, ...patch};
    for (const watch of watchers) watch({...state});
    return {...state};
  }
  const radio = {
    stations: async () => stations.map(station => ({...station})),
    async play(options = {}) {
      const station = stations.find(station => station.id === (options.station ?? state.station));
      if (!station) throw new Error("INVALID_RADIO_STATION");
      return update({station:station.id, bpm:station.bpm, track:station.id === state.station ? state.track : 1, playing:true, beatStartedAt:Date.now()});
    },
    pause: async () => update({playing:false, beatStartedAt:null}),
    next: async () => update({track:state.track === 1 ? 2 : 1, beatStartedAt:state.playing ? Date.now() : null}),
    onChange(watch) {
      if (typeof watch !== "function") throw new TypeError("MIXEL_CALLBACK");
      watchers.add(watch); watch({...state});
      return () => { watchers.delete(watch); };
    },
    mountPicker(element) {
      const picker = document.createElement("select");
      picker.setAttribute("aria-label", "Mixel Radio");
      stations.forEach(station => picker.add(new Option(station.label, station.id)));
      element.appendChild(picker);
      const off = radio.onChange(value => { picker.value = value.station; });
      picker.onchange = () => { void radio.play({station: picker.value}); };
      return () => { off(); picker.remove(); };
    },
  };
  return radio;
}

function validField(key) {
  return typeof key === "string" && /^[a-z][a-z0-9_-]{0,47}$/.test(key) && key !== "constructor" && key !== "prototype";
}
function localFields(fields, limit, accept) {
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) throw new Error("INVALID_LEADERBOARD_RUN");
  const keys = Object.keys(fields).sort();
  if (keys.length > limit || keys.some(key => !validField(key) || !accept(fields[key]))) {
    throw new Error("INVALID_LEADERBOARD_RUN");
  }
  return Object.fromEntries(keys.map(key => [key, fields[key]]));
}

const LOCAL_ROOM_BOTS = [
  { name: "Minty Cube", avatarSeed: "bot-toy-mint-01" },
  { name: "Orb-Bot 09", avatarSeed: "bot-toy-orbbot-02" },
  { name: "Mochi Fox", avatarSeed: "bot-toy-fox-03" },
  { name: "Sparky Bean", avatarSeed: "bot-toy-spark-04" },
  { name: "Pixel Neko", avatarSeed: "bot-toy-neko-05" },
  { name: "Cobalt Dino", avatarSeed: "bot-toy-dino-06" },
  { name: "Sunny Robo", avatarSeed: "bot-toy-sunny-07" },
  { name: "Berry Scout", avatarSeed: "bot-toy-berry-08" },
  { name: "Turbo Toad", avatarSeed: "bot-toy-toad-09" },
  { name: "Yuzu Mage", avatarSeed: "bot-toy-yuzu-10" },
  { name: "Cloud Puff", avatarSeed: "bot-toy-cloud-11" },
  { name: "Bento Knight", avatarSeed: "bot-toy-bento-12" },
];

function createRoomClient() {
  return {
    async connect(options) {
      if (!options || typeof options.gameId !== "string" || !/^[a-zA-Z0-9_-]{2,48}$/.test(options.gameId)) {
        throw new Error("INVALID_ROOM_GAME_ID");
      }
      const gameId = options.gameId;
      const roomId =
        typeof options.roomId === "string" && /^[a-zA-Z0-9_-]{2,48}$/.test(options.roomId)
          ? options.roomId
          : `pub-${Math.random().toString(36).slice(2, 7)}`;
      const maxPlayers = Math.max(2, Math.min(12, Math.floor(Number(options.maxPlayers) || 6)));
      const targetFill = Math.max(1, Math.min(maxPlayers, Math.floor(Number(options.targetFill) || maxPlayers)));
      const botBackfill = options.botBackfill !== false;
      const botBackfillDelayMs = Math.max(0, Math.floor(Number(options.botBackfillDelayMs ?? 3000)));
      const name = String(options.name || "Mixel Player").slice(0, 28);
      const avatarSeed = String(options.avatarSeed || `seed:${name}`).slice(0, 80);
      const initialState = options.initialState ? { ...options.initialState } : { x: 0, y: 0, z: 0, yaw: 0, action: "idle" };

      const snapListeners = new Set();
      const updateListeners = new Set();
      const actionListeners = new Set();

      let inviteUrl = `?room=${encodeURIComponent(roomId)}`;
      try {
        if (typeof location !== "undefined" && location?.href) {
          const u = new URL(location.href);
          u.searchParams.set("room", roomId);
          inviteUrl = u.href;
        }
      } catch {}

      const emitSnapshot = snapshot => {
        for (const fn of snapListeners) fn(snapshot);
      };

      const startLocalBots = () => {
        const selfId = `local_${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;
        const members = [{ id: selfId, name, avatarSeed, isBot: false, seat: 0, joinedAt: Date.now(), state: { ...initialState } }];
        let closed = false;
        const makeSnapshot = () => ({
          gameId,
          roomId,
          maxPlayers,
          targetFill,
          hostId: selfId,
          serverTime: Date.now(),
          members: members.map(m => ({ ...m, state: { ...m.state } })),
        });
        const timer =
          botBackfill && targetFill > 1
            ? setTimeout(() => {
                if (closed) return;
                for (let seat = 1; seat < targetFill; seat++) {
                  const pick = LOCAL_ROOM_BOTS[(seat - 1) % LOCAL_ROOM_BOTS.length];
                  members.push({
                    id: `bot_${roomId.slice(0, 6)}_s${seat}`,
                    name: pick.name,
                    avatarSeed: pick.avatarSeed,
                    isBot: true,
                    seat,
                    joinedAt: Date.now(),
                    state: { x: 0, y: 0, z: 0, yaw: 0, action: "idle" },
                  });
                }
                emitSnapshot(makeSnapshot());
              }, botBackfillDelayMs)
            : null;

        return {
          selfId,
          gameId,
          roomId,
          transport: "local-bots",
          inviteUrl,
          members: () => members.map(m => ({ ...m, state: { ...m.state } })),
          sendState(patch) {
            if (closed || !patch || typeof patch !== "object") return;
            Object.assign(members[0].state, patch);
            const now = Date.now();
            for (const fn of updateListeners) fn([{ id: selfId, patch: { ...patch } }], now);
          },
          sendAction(kind, payload, targetId) {
            if (closed) return;
            const ev = { fromId: selfId, kind, targetId, payload, serverTime: Date.now() };
            for (const fn of actionListeners) fn(ev);
          },
          onSnapshot(fn) {
            snapListeners.add(fn);
            fn(makeSnapshot());
            return () => snapListeners.delete(fn);
          },
          onUpdate(fn) {
            updateListeners.add(fn);
            return () => updateListeners.delete(fn);
          },
          onAction(fn) {
            actionListeners.add(fn);
            return () => actionListeners.delete(fn);
          },
          close() {
            closed = true;
            if (timer) clearTimeout(timer);
            snapListeners.clear();
            updateListeners.clear();
            actionListeners.clear();
          },
        };
      };

      const gatewayUrl = typeof options.gatewayUrl === "string" ? options.gatewayUrl.trim().replace(/\/+$/, "") : "";
      if (!gatewayUrl || typeof WebSocket === "undefined") {
        return startLocalBots();
      }

      const wsBase = gatewayUrl.replace(/^http:/i, "ws:").replace(/^https:/i, "wss:");
      const wsUrl = `${wsBase}/l2/room/${encodeURIComponent(gameId)}/${encodeURIComponent(roomId)}?max=${maxPlayers}&fill=${targetFill}&bots=${botBackfill ? "1" : "0"}`;

      return await new Promise(resolve => {
        let settled = false;
        let ws;
        try {
          ws = new WebSocket(wsUrl);
        } catch {
          resolve(startLocalBots());
          return;
        }
        let selfId = "";
        let members = [];
        let hostId = null;
        const makeSnapshot = serverTime => ({
          gameId,
          roomId,
          maxPlayers,
          targetFill,
          hostId,
          serverTime: serverTime || Date.now(),
          members: members.map(m => ({ ...m, state: { ...m.state } })),
        });
        const fallbackTimer = setTimeout(() => {
          if (!settled) {
            settled = true;
            try { ws.close(); } catch {}
            resolve(startLocalBots());
          }
        }, 3500);

        ws.addEventListener("open", () => {
          ws.send(JSON.stringify({ type: "join", name, avatarSeed, initialState }));
        });
        ws.addEventListener("error", () => {
          if (!settled) {
            settled = true;
            clearTimeout(fallbackTimer);
            resolve(startLocalBots());
          }
        });
        ws.addEventListener("message", event => {
          let msg;
          try { msg = JSON.parse(String(event.data)); } catch { return; }
          if (msg.type === "welcome") {
            selfId = msg.selfId;
            hostId = msg.snapshot.hostId;
            members = msg.snapshot.members.slice();
            if (!settled) {
              settled = true;
              clearTimeout(fallbackTimer);
              resolve({
                selfId,
                gameId,
                roomId,
                transport: "ws",
                inviteUrl,
                members: () => members.map(m => ({ ...m, state: { ...m.state } })),
                sendState(patch) {
                  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "state", patch }));
                },
                sendAction(kind, payload, targetId) {
                  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: "action", kind, payload, targetId }));
                },
                onSnapshot(fn) {
                  snapListeners.add(fn);
                  fn(makeSnapshot(msg.snapshot.serverTime));
                  return () => snapListeners.delete(fn);
                },
                onUpdate(fn) {
                  updateListeners.add(fn);
                  return () => updateListeners.delete(fn);
                },
                onAction(fn) {
                  actionListeners.add(fn);
                  return () => actionListeners.delete(fn);
                },
                close() {
                  snapListeners.clear();
                  updateListeners.clear();
                  actionListeners.clear();
                  try { ws.close(1000, "Leave"); } catch {}
                },
              });
            }
            emitSnapshot(makeSnapshot(msg.snapshot.serverTime));
          } else if (msg.type === "member_join") {
            if (msg.replacedBotId) members = members.filter(m => m.id !== msg.replacedBotId);
            members = [...members.filter(m => m.id !== msg.member.id), msg.member].sort((a, b) => a.seat - b.seat);
            emitSnapshot(makeSnapshot(Date.now()));
          } else if (msg.type === "member_leave") {
            members = members.filter(m => m.id !== msg.memberId);
            hostId = msg.newHostId;
            emitSnapshot(makeSnapshot(Date.now()));
          } else if (msg.type === "state_batch") {
            for (const item of msg.updates) {
              const target = members.find(m => m.id === item.id);
              if (target) Object.assign(target.state, item.patch);
            }
            for (const fn of updateListeners) fn(msg.updates, msg.serverTime);
          } else if (msg.type === "action") {
            for (const fn of actionListeners) fn(msg);
          }
        });
      });
    },
  };
}

const roomClient = createRoomClient();

function developmentPlayer() {
  const boards = new Map();
  let totalRuns = 0;
  const avatar = {recipe:"v1.ti-pearl.visor-amber.eyes-arc.ears-m.aura-none",portraitUrl:()=> "data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect x="4" y="8" width="32" height="26" rx="10" fill="#e3dfd5"/><rect x="8" y="15" width="24" height="13" rx="6" fill="#151820"/><path d="M14 20v4m12-4v4" stroke="#f5cf83" stroke-width="3"/></svg>')};
  const player = {name:"Local player",signedIn:true,stats:async()=>({runs:totalRuns,xp:totalRuns,level:1+Math.floor(totalRuns/10)})};
  const watchAvatar = fn=>{fn(avatar);return ()=>{};};
  const key = "mixel-dev-ghosts:" + location.pathname;
  const ghostStore = () => JSON.parse(localStorage.getItem(key) || "{}");
  const linkWith = (key, value) => { const url = new URL(location.href); url.searchParams.set(key,value); return url.href; };
  const challenge = {
    get current(){return ghostStore()[new URL(location.href).searchParams.get("challenge")] ?? null;},
    get best(){return Object.values(ghostStore()).sort((a,b)=>b.score-a.score)[0] ?? null;},
    async create({score,seed,ghostData}){
      const data=JSON.stringify(ghostData);
      if (!Number.isFinite(score) || !data || new TextEncoder().encode(data).length>16384 ||
        !(Number.isSafeInteger(seed)||typeof seed==="string" && /^[A-Za-z0-9_-]{1,64}$/.test(seed))) throw Error("INVALID_GHOST");
      const id=crypto.randomUUID(), records=ghostStore();
      records[id]={id,gameId:location.pathname,buildId:"local",score,seed,ghostData,name:player.name,avatarRecipe:avatar.recipe};
      localStorage.setItem(key,JSON.stringify(records));return {id,url:linkWith("challenge",id)};
    }
  };
  const invite = {get code(){return new URL(location.href).searchParams.get("invite");},link(code){
    if (typeof code !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(code)) throw Error("INVALID_INVITE");
    return linkWith("invite",code);
  }};
  avatar.watchAvatar=watchAvatar;
  return {player,avatar,watchAvatar,challenge,invite,radio:developmentRadio(),room:roomClient,init:async()=>({player,avatar}),ready(){},state(){},leaderboard(key){
    if (!validField(key)) throw new Error("INVALID_BOARD");
    if (!boards.has(key)) boards.set(key, new Map());
    const runs = boards.get(key);

    async function submitRun(run) {
      if (!run || !Number.isFinite(run.score)) throw new Error("INVALID_LEADERBOARD_RUN");
      const runId = run.runId ?? crypto.randomUUID();
      if (typeof runId !== "string" || !/^[a-zA-Z0-9._:-]{1,128}$/.test(runId)) throw new Error("INVALID_RUN_ID");
      const columns = localFields(run.columns ?? {}, 8, Number.isFinite);
      const variants = localFields(run.variants ?? {}, 3, value => typeof value === "string");
      const values = { score:run.score, columns, variants };
      const fingerprint = JSON.stringify(values);
      let saved = runs.get(runId);
      if (saved && saved.fingerprint !== fingerprint) throw new Error("RUN_ID_CONFLICT");
      if (!saved) {
        saved = {id:crypto.randomUUID(), fingerprint, values};
        runs.set(runId, saved);
        totalRuns++;
      }
      return {id:saved.id, score:saved.values.score, trust:"unverified"};
    }

    async function query({ sort = "score", filter = {}, limit = 20 } = {}) {
      if (!Number.isInteger(limit) || limit < 1 || limit > 100 || (!validField(sort) && sort !== "runCount") ||
          !filter || typeof filter !== "object" || Array.isArray(filter) || Object.keys(filter).length > 3 ||
          Object.entries(filter).some(([k,v]) => !validField(k) || typeof v !== "string")) {
        throw new Error("INVALID_BOARD_QUERY");
      }
      const selected = [...runs].filter(([, saved]) => Object.entries(filter).every(([k,v]) => saved.values.variants[k] === v));
      const runCount = selected.length;
      const rows = selected.map(([runId, saved]) => ({
        score:saved.values.score, columns:{...saved.values.columns}, variants:{...saved.values.variants},
        id:saved.id, runId, playerId:"local", name:player.name, avatarRecipe:avatar.recipe,
        runCount, xp:runCount, level:1+Math.floor(runCount/10), rank:0,
      }));
      const metric = row => ["score","runCount","xp","level"].includes(sort) ? row[sort] : row.columns[sort];
      rows.sort((a,b) => (metric(b) ?? -Infinity) - (metric(a) ?? -Infinity));
      for (let i=0; i<rows.length; i++) rows[i].rank = i > 0 && metric(rows[i-1]) === metric(rows[i]) ? rows[i-1].rank : i+1;
      return {total:runCount, entries:rows.slice(0,limit)};
    }
    // The standalone fixture has one identity, so its own and nearby rows coincide.
    return {submit:(score,options)=>submitRun({...options,score}), submitRun, top:query, me:query, around:query};
  }};
}
function client(){
  if(typeof window!=="undefined"){
    if(window.MIXEL)return window.MIXEL;
    if(window===window.parent && ["localhost","127.0.0.1","[::1]"].includes(location.hostname) && new URLSearchParams(location.search).get("mixel-dev-player")==="signed-in")return mock??=developmentPlayer();
  }
  throw new Error("MIXEL_HOST_UNAVAILABLE");
}
let viewportGuardInstalled = false;
function installSdkViewportGuard() {
  if (viewportGuardInstalled || typeof window === "undefined") return;
  viewportGuardInstalled = true;
  const nonText = new Set(["button", "submit", "reset", "checkbox", "radio", "range", "color", "file", "image"]);
  const isEditable = (target) => {
    if (!target || typeof Element === "undefined" || !(target instanceof Element)) return false;
    if (target.closest("[data-allow-contextmenu]")) return true;
    if (typeof HTMLInputElement !== "undefined" && target instanceof HTMLInputElement) {
      return !nonText.has((target.type || "text").toLowerCase());
    }
    if (typeof HTMLTextAreaElement !== "undefined" && target instanceof HTMLTextAreaElement) return true;
    return target.isContentEditable === true;
  };
  window.addEventListener(
    "contextmenu",
    (e) => {
      if (!isEditable(e.target)) e.preventDefault();
    },
    { capture: true },
  );
  const blockNavBtn = (e) => {
    if (e.button === 3 || e.button === 4) e.preventDefault();
  };
  window.addEventListener("mousedown", blockNavBtn, { capture: true });
  window.addEventListener("auxclick", blockNavBtn, { capture: true });
}
if (typeof window !== "undefined" && window !== window.parent) {
  installSdkViewportGuard();
}

export const MIXEL = {init:()=>{installSdkViewportGuard();return client().init();},ready:meta=>{installSdkViewportGuard();return client().ready(meta);},guardViewport:installSdkViewportGuard,get player(){return client().player;},get avatar(){return client().avatar;},
  get challenge(){return client().challenge;},get invite(){return client().invite;},get radio(){return client().radio;},get room(){return roomClient;},
  watchAvatar:fn=>client().watchAvatar(fn),leaderboard:key=>client().leaderboard(key),state:(fn,frame)=>client().state(fn,frame)};
export default MIXEL;
