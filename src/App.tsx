import { BrowserRouter, Routes, Route } from "react-router";

import "./App.css";

import { QueryClientProvider } from "@/lib/query";
import { AppGate } from "@/components/app-gate";
import { ChatRoute } from "@/routes/chat-route";
import { ChithiRoute } from "@/routes/chithi-route";
import { Free4TalkRoute } from "@/routes/free4talk-route";
import { ChithiLinksRoute } from "@/routes/chithi-links-route";
import { SettingsRoute } from "@/routes/settings-route";
export default function App() {
  return (
    <BrowserRouter>
      <AppGate>
        <QueryClientProvider>
          <Routes>
            <Route path="/" element={<ChatRoute />} />
            <Route path="/chithi" element={<ChithiRoute />} />
            <Route path="/free4talk" element={<Free4TalkRoute />} />
            <Route path="/chithi-links" element={<ChithiLinksRoute />} />
            <Route path="/settings" element={<SettingsRoute />} />
          </Routes>
        </QueryClientProvider>
      </AppGate>
    </BrowserRouter>
  );
}
