import type { Viewport } from "next";
import { ThemeProvider } from "@/components/theme";
import { Toaster } from "@/components/ui/sonner";
import { UpdateNotice } from "@/components/update-notice";

// On Android, the on-screen keyboard shrinks the app instead of sliding over it, so the message box sits right above
// the keyboard and the top bar stays put, as in other chat apps. (iPhones already behave this way and ignore this.)
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

/** Everything except the public website: themes (dark by default) and toasts. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <ThemeProvider>
      {children}
      {/* On phones, under the top bar: a note there would cover the menu button for as long as it stays. */}
      <Toaster position="top-center" mobileOffset={{ top: 60 }} />
      <UpdateNotice />
    </ThemeProvider>
  );
}
