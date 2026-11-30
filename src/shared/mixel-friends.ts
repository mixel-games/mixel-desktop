export interface MixelFriend {
  id: string;
  name: string;
  avatarRecipe?: string;
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export type FriendList = { status: "ready"; items: MixelFriend[] } | { status: "disabled" } | { status: "signed-out" };
export type FriendRoute = "friends/capabilities" | "friends?tab=friends";

export async function readFriendList(owner: string, read: (path: FriendRoute) => Promise<unknown>): Promise<FriendList> {
  const capability = await read("friends/capabilities");
  if (!record(capability) || capability.contractVersion !== 1 || typeof capability.enabled !== "boolean")
    throw new Error("Invalid Mixel friends capability");
  if (!capability.enabled) return { status: "disabled" };
  const page = await read("friends?tab=friends");
  if (record(page) && record(page.error)) {
    if (page.error.code === "AUTH_REQUIRED") return { status: "signed-out" };
    if (page.error.code === "FRIENDS_UNAVAILABLE") return { status: "disabled" };
  }
  return { status: "ready", items: mixelFriendsPreview(page, owner) };
}

export function mixelFriendsPreview(value: unknown, owner: string): MixelFriend[] {
  if (!record(value) || value.contractVersion !== 1 || value.viewerId !== owner || !Array.isArray(value.items))
    throw new Error("Invalid Mixel friends response");
  return value.items
    .flatMap((row): MixelFriend[] => {
      if (
        !record(row) ||
        typeof row.id !== "string" ||
        !/^[a-zA-Z0-9_-]{1,128}$/.test(row.id) ||
        typeof row.name !== "string" ||
        !record(row.relationship) ||
        row.relationship.state !== "friends"
      )
        return [];
      return [
        {
          id: row.id,
          name: row.name,
          ...(typeof row.residentRecipe === "string" &&
            /^[a-zA-Z0-9._-]{1,200}$/.test(row.residentRecipe) && { avatarRecipe: row.residentRecipe }),
        },
      ];
    })
    .slice(0, 20);
}
