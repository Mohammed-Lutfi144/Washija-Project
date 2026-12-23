import "server-only";
import { cookies } from "next/headers";
import { LANG_COOKIE, type Lang } from "./index";

export const getLang = async (): Promise<Lang> => ((await cookies()).get(LANG_COOKIE)?.value === "en" ? "en" : "ar");
