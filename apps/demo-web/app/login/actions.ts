"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SIGNED_OUT_COOKIE } from "../../lib/session";

export async function signIn() {
  (await cookies()).delete(SIGNED_OUT_COOKIE);
  redirect("/");
}

export async function signOut() {
  (await cookies()).set(SIGNED_OUT_COOKIE, "1");
  redirect("/login");
}
