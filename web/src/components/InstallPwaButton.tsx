import { useEffect, useState } from "react";
import { Download, Share } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform?: string }>;
}

export function InstallPwaButton({ variant = "outline" }: { variant?: "outline" | "secondary" }) {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent) && !window.matchMedia("(display-mode: standalone)").matches);
    setInstalled(window.matchMedia("(display-mode: standalone)").matches);
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => { setInstalled(true); setPrompt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = async () => {
    if (prompt) {
      await prompt.prompt();
      const result = await prompt.userChoice;
      if (result.outcome === "accepted") setPrompt(null);
      return;
    }
    setHelpOpen(true);
  };

  if (installed) return <span className="installed-note">Spendwise is installed on this device</span>;
  if (!prompt && !ios) return null;

  return (
    <>
      <Button variant={variant} onClick={() => void install()} className="install-button">
        <Download size={16} /> Add to home screen
      </Button>
      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent className="dialog-content">
          <DialogHeader>
            <DialogTitle>Keep Spendwise close</DialogTitle>
            <DialogDescription>Install this web app from your browser. This is a home-screen PWA, not an APK or App Store download.</DialogDescription>
          </DialogHeader>
          <div className="install-steps">
            <span className="install-step-icon"><Share size={18} /></span>
            <p>In Safari, tap <strong>Share</strong>, choose <strong>Add to Home Screen</strong>, then confirm.</p>
          </div>
          <p className="field-note">An HTTPS connection is required for installation and offline support.</p>
        </DialogContent>
      </Dialog>
    </>
  );
}
