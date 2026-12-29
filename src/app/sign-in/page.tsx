import { redirect } from "next/navigation";
import { SignInForm } from "@/components/SignInForm";
import { isDemo } from "@/server";
import "./sign-in.css";

export const dynamic = "force-dynamic";

/** Only a company with its own tables has accounts. The demo opens without them. */
export default function SignInPage() {
  if (isDemo()) redirect("/");
  return <main className="sign-in"><SignInForm /></main>;
}
