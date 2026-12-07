import { redirect } from "next/navigation";

import { currentUser } from "../_server/accounts";
import { homeFor } from "../_server/home";

/** Nothing at this address inside the Student frame: home, as everywhere (decision 150). */
export default async function StudentNotFound(): Promise<never> {
  redirect(homeFor(await currentUser()));
}
