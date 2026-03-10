import { ChatPage } from "~/components/ChatPage";
import type { Route } from "./+types/home";

export function meta(_args: Route.MetaArgs) {
  return [
    { title: "Branch Chat" },
    { name: "description", content: "AIとのブランチ会話アプリ" },
  ];
}

export default function Home() {
  return <ChatPage />;
}
