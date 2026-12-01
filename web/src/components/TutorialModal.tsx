import { BookOpen, Bot, CalendarCheck2, CirclePlus, Compass, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const steps = [
  {
    icon: CirclePlus,
    title: "1. Add Income & Expenses",
    detail: "Open Transactions and click 'Add transaction' to enter money manually, or click 'Import CSV' to upload a spreadsheet.",
  },
  {
    icon: CalendarCheck2,
    title: "2. Set Monthly Budgets & Trip Goals",
    detail: "Open Budgets to set category limits (like Food and Shopping), add savings goals (such as your Trip target), and track progress.",
  },
  {
    icon: Compass,
    title: "3. Set Savings Priorities (Myself vs. Friends)",
    detail: "On Budgets, set your monthly savings target and choose what percentage goes to Myself vs. Friends.",
  },
  {
    icon: Sparkles,
    title: "4. Track Category Savings & Insights",
    detail: "Check Insights to review unusual transactions, next-month expense forecasts, and whether cutting back on Shopping or Food is working.",
  },
  {
    icon: Bot,
    title: "5. Ask Spendwise Assistant",
    detail: "Ask questions like 'Predict how much I can save next month', 'What do I need to save for my trip?', or 'How much can I save for myself and for my friends?'",
  },
];

export function TutorialModal({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="dialog-content">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><BookOpen size={17} /> Spendwise Quick Tutorial</DialogTitle>
          <DialogDescription>Five simple steps to track spending, set trip goals, and plan your savings.</DialogDescription>
        </DialogHeader>
        <div className="tutorial-steps">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <div className="tutorial-step" key={step.title}>
                <span className="tutorial-step-icon"><Icon size={15} /></span>
                <div>
                  <strong>{step.title}</strong>
                  <p>{step.detail}</p>
                </div>
              </div>
            );
          })}
        </div>
        <div className="dialog-actions">
          <Button type="button" onClick={() => onOpenChange(false)}>Got it</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
