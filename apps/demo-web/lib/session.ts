import { cookies } from "next/headers";

/** Stands in for a real session. The demo starts signed in, so the cookie marks who has left. */
export const SIGNED_OUT_COOKIE = "signed-out";

export const isSignedIn = async () => !(await cookies()).has(SIGNED_OUT_COOKIE);
