import type { Metadata } from "next";
import { ClassMaker } from "./class-maker";

export const metadata: Metadata = {
  title: "Class links · MoonlightC",
  description: "Make one free link for your class with the study kits you pick. Students open it with no account.",
};

export default function Page() {
  return <ClassMaker />;
}
