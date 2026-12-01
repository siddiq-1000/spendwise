import { useEffect, useState, type FormEvent } from "react";
import { Compass, Plus, Target, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SectionCard } from "@/components/Surface";
import { api } from "@/lib/api";
import { useWorkspace } from "@/lib/workspace-context";

interface SavingsGoal {
  id: number;
  title: string;
  target: number;
  saved: number;
  remaining: number;
  percent: number;
  target_period: string;
  priority_bucket: "myself" | "friends" | "shared";
}

interface SavingsPriority {
  monthly_target: number;
  myself_percent: number;
  friends_percent: number;
}

function inr(amount: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);
}

export function SavingsGoalsPanel() {
  const workspace = useWorkspace();
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [priority, setPriority] = useState<SavingsPriority>({ monthly_target: 0, myself_percent: 70, friends_percent: 30 });
  const [monthlyTarget, setMonthlyTarget] = useState("0");
  const [myselfPct, setMyselfPct] = useState("70");
  const [goalTitle, setGoalTitle] = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalSaved, setGoalSaved] = useState("0");
  const [goalBucket, setGoalBucket] = useState<"myself" | "friends" | "shared">("myself");
  const [goalPeriod, setGoalPeriod] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (workspace.offlineOnly || !workspace.online) return;
    try {
      const data = await api<{ goals: SavingsGoal[]; priority: SavingsPriority }>("/api/goals", {
        headers: { "X-Spendwise-Owner": workspace.ownerId },
      });
      setGoals(data.goals);
      setPriority(data.priority);
      setMonthlyTarget(String(data.priority.monthly_target || 0));
      setMyselfPct(String(data.priority.myself_percent));
    } catch {
      // Ignore if offline or unauthenticated.
    }
  };

  useEffect(() => {
    void load();
  }, [workspace.ownerId, workspace.online, workspace.offlineOnly]);

  const savePriority = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setStatus(null);
    const myself = Math.min(100, Math.max(0, Math.round(Number(myselfPct) || 0)));
    const friends = 100 - myself;
    const target = Math.max(0, Number(monthlyTarget) || 0);
    try {
      const updated = await api<SavingsPriority>("/api/goals/priority", {
        method: "PUT",
        headers: { "X-Spendwise-Owner": workspace.ownerId },
        body: { monthly_target: target, myself_percent: myself, friends_percent: friends },
      });
      setPriority(updated);
      setMyselfPct(String(updated.myself_percent));
      setStatus("Saved monthly target and Myself/Friends priority split.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save priorities.");
    }
  };

  const addGoal = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setStatus(null);
    const target = Number(goalTarget);
    const saved = Math.max(0, Number(goalSaved) || 0);
    if (!goalTitle.trim() || !Number.isFinite(target) || target <= 0) {
      setError("Enter a goal name (e.g. Goa Trip) and a positive target amount.");
      return;
    }
    try {
      await api("/api/goals", {
        method: "POST",
        headers: { "X-Spendwise-Owner": workspace.ownerId },
        body: {
          title: goalTitle.trim(),
          target,
          saved,
          target_period: goalPeriod.trim(),
          priority_bucket: goalBucket,
        },
      });
      setGoalTitle("");
      setGoalTarget("");
      setGoalSaved("0");
      setGoalPeriod("");
      setStatus("Added savings goal.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add goal.");
    }
  };

  const addProgress = async (goal: SavingsGoal, delta: number) => {
    try {
      await api(`/api/goals/${goal.id}`, {
        method: "PATCH",
        headers: { "X-Spendwise-Owner": workspace.ownerId },
        body: { saved: Math.min(goal.target, goal.saved + delta) },
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update goal.");
    }
  };

  const removeGoal = async (id: number) => {
    try {
      await api(`/api/goals/${id}`, {
        method: "DELETE",
        headers: { "X-Spendwise-Owner": workspace.ownerId },
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete goal.");
    }
  };

  const liveMyself = Math.min(100, Math.max(0, Math.round(Number(myselfPct) || 0)));
  const liveFriends = 100 - liveMyself;
  const livePool = Math.max(0, Number(monthlyTarget) || 0);

  return (
    <div className="goals-grid">
      <SectionCard title="Savings priorities & target" subtitle="Set your monthly savings target and split between Myself & Friends">
        <form className="form-grid" onSubmit={(e) => void savePriority(e)}>
          <div className="field-row">
            <Label htmlFor="priority-target">Monthly savings target (₹)</Label>
            <Input id="priority-target" type="number" min="0" step="any" value={monthlyTarget} onChange={(e) => setMonthlyTarget(e.target.value)} />
          </div>
          <div className="field-split">
            <div className="field-row">
              <Label htmlFor="priority-myself">For Myself (%)</Label>
              <Input id="priority-myself" type="number" min="0" max="100" value={myselfPct} onChange={(e) => setMyselfPct(e.target.value)} />
            </div>
            <div className="field-row">
              <Label htmlFor="priority-friends">For Friends (%)</Label>
              <Input id="priority-friends" type="number" value={liveFriends} readOnly />
            </div>
          </div>
          <p className="field-note">
            <Compass size={13} style={{ display: "inline", marginRight: 5 }} />
            Allocation: <strong>{inr(livePool * (liveMyself / 100))}</strong> for Myself ({liveMyself}%) · <strong>{inr(livePool * (liveFriends / 100))}</strong> for Friends ({liveFriends}%).
          </p>
          <Button type="submit" size="sm">Save target & priorities</Button>
        </form>
      </SectionCard>

      <SectionCard title="Trip & savings goals" subtitle="Add targets for trips or personal milestones">
        <form className="form-grid" onSubmit={(e) => void addGoal(e)}>
          <div className="field-split">
            <div className="field-row">
              <Label htmlFor="goal-title">Goal name</Label>
              <Input id="goal-title" placeholder="e.g. Goa Trip" value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} />
            </div>
            <div className="field-row">
              <Label htmlFor="goal-target">Target (₹)</Label>
              <Input id="goal-target" type="number" min="1" step="any" placeholder="25000" value={goalTarget} onChange={(e) => setGoalTarget(e.target.value)} />
            </div>
          </div>
          <div className="field-split">
            <div className="field-row">
              <Label htmlFor="goal-saved">Saved so far (₹)</Label>
              <Input id="goal-saved" type="number" min="0" step="any" value={goalSaved} onChange={(e) => setGoalSaved(e.target.value)} />
            </div>
            <div className="field-row">
              <Label>Priority bucket</Label>
              <Select value={goalBucket} onValueChange={(v) => setGoalBucket(v as "myself" | "friends" | "shared")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="myself">Myself</SelectItem>
                  <SelectItem value="friends">Friends</SelectItem>
                  <SelectItem value="shared">Shared</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="field-row">
            <Label htmlFor="goal-period">Target month (optional)</Label>
            <Input id="goal-period" type="month" value={goalPeriod} onChange={(e) => setGoalPeriod(e.target.value)} />
          </div>
          <Button type="submit" size="sm"><Plus size={14} />Add goal</Button>
        </form>

        {goals.length > 0 && (
          <div className="goal-list">
            {goals.map((g) => (
              <div className="goal-item" key={g.id}>
                <div className="goal-item-head">
                  <strong><Target size={14} /> {g.title}</strong>
                  <span className="sample-badge">{g.priority_bucket.toUpperCase()}</span>
                </div>
                <div className="goal-item-nums">
                  <span>{inr(g.saved)} saved of {inr(g.target)} ({g.percent}%)</span>
                  <span>{inr(g.remaining)} left{g.target_period ? ` · by ${g.target_period}` : ""}</span>
                </div>
                <Progress value={g.percent} className="budget-progress progress-safe" />
                <div className="goal-item-actions">
                  <Button type="button" size="sm" variant="outline" onClick={() => void addProgress(g, 500)}>+ ₹500</Button>
                  <Button type="button" size="icon" variant="ghost" aria-label={`Delete ${g.title}`} onClick={() => void removeGoal(g.id)}><Trash2 size={14} /></Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
      {error && <p className="inline-error" role="alert">{error}</p>}
      {status && <p className="inline-success">{status}</p>}
    </div>
  );
}
