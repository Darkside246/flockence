import { redirect } from "next/navigation";

/** Houses and pens are one page now (/housing); old links keep working. */
export default function MovedToHousing() {
  redirect("/housing");
}
