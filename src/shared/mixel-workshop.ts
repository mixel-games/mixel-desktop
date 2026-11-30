export const MixelWorkshopState = {
  Connected: "connected",
  Verify: "verify",
  SignedOut: "signed-out",
} as const;

export type MixelWorkshopState =
  | { status: typeof MixelWorkshopState.Connected; id: string; name: string; credits: number; avatar?: string; joinedAt?: string; held?: number; locked?: number }
  | { status: typeof MixelWorkshopState.SignedOut }
  | { status: typeof MixelWorkshopState.Verify; userCode: string };
