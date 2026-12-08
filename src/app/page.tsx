import { redirect } from "next/navigation";
import { getVerifiedUser } from "@/lib/auth";

export default async function HomePage() {
  const auth = await getVerifiedUser();
  redirect(auth ? "/dashboard" : "/login");
}
