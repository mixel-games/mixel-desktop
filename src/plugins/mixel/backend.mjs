// First-party API 3 plugin. The host owns the account and the fixed platform routes.
function models(args, ctx) {
  if (Object.keys(args ?? {}).length) throw new Error("The model catalog takes no arguments.");
  return ctx.host("mixel.models", {});
}
export function activate() {
  return {
    action(name, args, ctx) {
      if (name === "models") return models(args, ctx);
      throw new Error("Unknown Mixel action.");
    },
    tool(name, args, ctx) {
      if (name === "edit" && typeof args?.instruction === "string" && typeof args?.model === "string")
        return ctx.host("mixel.edit", { instruction: args.instruction, model: args.model });
      if (name === "models") return models(args, ctx);
      if (name === "games" && args && Object.keys(args).length === 1 &&
          typeof args.query === "string" && args.query.trim().length > 0 && args.query.length <= 100)
        return ctx.host("mixel.games", { query: args.query.trim() });
      throw new Error("Search public Mixel games with a query of 1 to 100 characters.");
    },
  };
}
