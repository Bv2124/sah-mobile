import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { OFFLINE_SUPPORTED, draftRepo } from "@/offline/db";
import { createDraftSaver, parseDraft } from "@/offline/drafts";
import { isOfflineRole } from "@/offline/runtime";
import type { ChecklistPhase } from "@/types/api";
import { type ChecklistDraft } from "@/utils/checklist";

export interface ChecklistDraftControls {
  /** True once the saved draft (if any) has been looked for. Show the form after this, so nothing flickers. */
  ready: boolean;
  /** Call with the draft after every change. It is saved a moment later. */
  onChange: (draft: ChecklistDraft) => void;
  /** The check was saved for real: forget the draft. */
  clear: () => Promise<void>;
}

/**
 * Keeps a half-filled pre-work or post-work check on the phone, one draft per person, service and phase: restored when the
 * screen opens again (after the app was closed or the phone restarted), saved ~0.5 s after each change, removed once the
 * check is saved, and removed on sign-out (clearOfflineData). `restore` receives the saved draft.
 */
export function useChecklistDraft(serviceId: string, phase: ChecklistPhase, restore: (draft: ChecklistDraft) => void): ChecklistDraftControls {
  const { user } = useAuth();
  const userId = user && isOfflineRole(user.role) && OFFLINE_SUPPORTED ? user.id : null;
  const [loaded, setLoaded] = useState(false);
  const restoreRef = useRef(restore);
  useEffect(() => {
    restoreRef.current = restore;
  }, [restore]);

  const saver = useMemo(
    () =>
      userId === null
        ? null
        : createDraftSaver({
            save: (draft) => draftRepo.put(userId, serviceId, phase, draft),
            remove: () => draftRepo.remove(userId, serviceId, phase),
          }),
    [userId, serviceId, phase],
  );

  useEffect(() => {
    if (userId === null) return;
    let cancelled = false;
    draftRepo
      .get<unknown>(userId, serviceId, phase)
      .then((saved) => {
        const draft = parseDraft(saved);
        if (!cancelled && draft) restoreRef.current(draft);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, serviceId, phase]);

  // Leaving the screen writes any change that is still waiting for its half second.
  useEffect(() => () => saver?.flush(), [saver]);

  const onChange = useCallback((draft: ChecklistDraft) => saver?.schedule(draft), [saver]);
  const clear = useCallback(async () => {
    await saver?.finish();
  }, [saver]);

  return { ready: userId === null || loaded, onChange, clear };
}
