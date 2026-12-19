import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { WorkoutDay, MuscleGroup, Exercise, ExerciseSet } from '../screens/Home';
import type { SetLog } from '../lib/progress';

/**
 * Fetch all workout days from Supabase with muscle groups and exercises nested.
 * Returns [] on error too; use fetchWorkoutDaysOrNull to tell "no days" from "failed".
 */
export async function fetchWorkoutDays(): Promise<WorkoutDay[]> {
  return (await fetchWorkoutDaysOrNull()) ?? [];
}

/**
 * Same as fetchWorkoutDays, but returns null when the request failed (offline, server error),
 * so the list cached on the phone is kept instead of being replaced by an empty one.
 */
export async function fetchWorkoutDaysOrNull(): Promise<WorkoutDay[] | null> {
  if (!isSupabaseConfigured) {
    console.log('[Supabase] Not configured.');
    return [];
  }

  try {
    const { data, error } = await supabase
      .from('workout_days')
      .select(`
        id,
        name,
        notes,
        position,
        muscle_groups (
          id,
          name,
          position,
          exercises (
            id,
            name,
            notes,
            position,
            exercise_sets (
              id,
              exercise_id,
              set_number,
              weight,
              reps,
              notes
            )
          )
        )
      `)
      .order('position', { ascending: true });

    if (error) {
      console.error('[Supabase] Error fetching workout days:', error.message);
      return null;
    }

    if (!data || data.length === 0) {
      return [];
    }

    // Map database shape to app model
    const mapped: WorkoutDay[] = data.map((wd: any) => ({
      id: wd.id,
      name: wd.name,
      note: wd.notes || '',
      icon: 'fitness-center',
      muscleGroups: (wd.muscle_groups || []).map((mg: any) => ({
        id: mg.id,
        name: mg.name,
        exercises: (mg.exercises || []).map((ex: any) => ({
          id: ex.id,
          name: ex.name,
          prescription: ex.notes || '',
          sets: (ex.exercise_sets || [])
            .map((set: any) => ({
              id: set.id,
              exerciseId: set.exercise_id,
              setNumber: set.set_number,
              weight: set.weight !== null ? Number(set.weight) : null,
              reps: set.reps !== null ? Number(set.reps) : null,
              previous: set.notes || null,
            }))
            .sort((a: any, b: any) => a.setNumber - b.setNumber),
        })),
      })),
    }));

    return mapped;
  } catch (err) {
    console.error('[Supabase] Unexpected error fetching workout days:', err);
    return null;
  }
}

/**
 * Persist a new workout day (with muscle groups & exercises) to Supabase.
 */
export async function saveWorkoutDay(day: WorkoutDay): Promise<WorkoutDay> {
  if (!isSupabaseConfigured) {
    return day;
  }

  try {
    // 1. Get current logged in user ID if available
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;

    const wdPayload: Record<string, any> = {
      name: day.name,
      notes: day.note,
    };
    if (userId) {
      wdPayload.user_id = userId;
    }

    // 2. Insert Workout Day
    const { data: wdData, error: wdError } = await supabase
      .from('workout_days')
      .insert(wdPayload)
      .select()
      .single();

    if (wdError) {
      console.error('[Supabase] Error saving workout day:', wdError.message);
      return day;
    }

    const savedWdId = wdData.id;
    const savedMuscleGroups: MuscleGroup[] = [];

    // 2. Insert Muscle Groups & Exercises
    for (let mgIdx = 0; mgIdx < day.muscleGroups.length; mgIdx++) {
      const mg = day.muscleGroups[mgIdx];
      const { data: mgData, error: mgError } = await supabase
        .from('muscle_groups')
        .insert({
          workout_day_id: savedWdId,
          name: mg.name,
          position: mgIdx,
        })
        .select()
        .single();

      if (mgError) {
        console.error('[Supabase] Error saving muscle group:', mgError.message);
        continue;
      }

      const savedMgId = mgData.id;
      const savedExercises: Exercise[] = [];

      for (let exIdx = 0; exIdx < mg.exercises.length; exIdx++) {
        const ex = mg.exercises[exIdx];
        const { data: exData, error: exError } = await supabase
          .from('exercises')
          .insert({
            muscle_group_id: savedMgId,
            name: ex.name,
            notes: ex.prescription,
            position: exIdx,
          })
          .select()
          .single();

        if (exError) {
          console.error('[Supabase] Error saving exercise:', exError.message);
          savedExercises.push(ex);
        } else {
          savedExercises.push({
            id: exData.id,
            name: exData.name,
            prescription: exData.notes || '',
          });
        }
      }

      savedMuscleGroups.push({
        id: savedMgId,
        name: mgData.name,
        exercises: savedExercises,
      });
    }

    return {
      id: savedWdId,
      name: wdData.name,
      note: wdData.notes || '',
      icon: 'fitness-center',
      muscleGroups: savedMuscleGroups,
    };
  } catch (err) {
    console.error('[Supabase] Unexpected error saving workout day:', err);
    return day;
  }
}

/**
 * Delete a workout day from Supabase.
 */
export async function deleteWorkoutDay(dayId: string): Promise<boolean> {
  if (!isSupabaseConfigured) {
    return true;
  }

  try {
    const { error } = await supabase
      .from('workout_days')
      .delete()
      .eq('id', dayId);

    if (error) {
      console.error('[Supabase] Error deleting workout day:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase] Unexpected error deleting workout day:', err);
    return false;
  }
}

/**
 * Save (upsert/delete) exercise sets for a given exercise.
 *
 * Strategy for "previous":
 *   - The `notes` column stores the previous performance as "weight x reps".
 *   - When saving, we look up what is currently in the DB for each set.
 *     If the set already exists and had real weight/reps, we carry those over
 *     into `notes` (the previous field) before writing the new values.
 *   - New sets get null notes (no previous data yet).
 *   - Deleted sets are removed from the DB.
 *
 * @param exerciseId  UUID of the exercise
 * @param currentSets The sets as they currently appear in Supabase (before edits)
 * @param updatedSets The new set list the user wants to save
 */
export async function saveExerciseSets(
  exerciseId: string,
  currentSets: ExerciseSet[],
  updatedSets: ExerciseSet[]
): Promise<boolean> {
  if (!isSupabaseConfigured) return true;

  try {
    // 1. Determine which sets were deleted
    const updatedIds = new Set(updatedSets.map((s) => s.id).filter((id) => !id.startsWith('new-')));
    const deletedIds = currentSets
      .filter((s) => !updatedIds.has(s.id))
      .map((s) => s.id);

    // 2. Delete removed sets
    if (deletedIds.length > 0) {
      const { error: delError } = await supabase
        .from('exercise_sets')
        .delete()
        .in('id', deletedIds);
      if (delError) {
        console.error('[Supabase] Error deleting sets:', delError.message);
      }
    }

    // 3. Build a quick lookup of current DB values so we can compute "previous"
    const currentBySetNumber = new Map<number, ExerciseSet>();
    for (const s of currentSets) {
      currentBySetNumber.set(s.setNumber, s);
    }

    // 4. Upsert each updated set
    for (const set of updatedSets) {
      const isNew = set.id.startsWith('new-');

      // Derive the "previous" notes value:
      //   - For existing sets: use the old weight/reps from the DB as the new previous
      //   - For new sets: keep whatever previous string exists (null for brand-new rows)
      let previousNotes: string | null = set.previous;
      if (!isNew) {
        const old = currentBySetNumber.get(set.setNumber);
        if (old && old.weight !== null && old.reps !== null) {
          previousNotes = `${old.weight} x ${old.reps}`;
        } else if (old) {
          previousNotes = old.previous;
        }
      }

      if (isNew) {
        // INSERT
        const { error: insError } = await supabase.from('exercise_sets').insert({
          exercise_id: exerciseId,
          set_number: set.setNumber,
          weight: set.weight,
          reps: set.reps,
          notes: previousNotes,
        });
        if (insError) {
          console.error('[Supabase] Error inserting set:', insError.message);
        }
      } else {
        // UPDATE
        const { error: updError } = await supabase
          .from('exercise_sets')
          .update({
            set_number: set.setNumber,
            weight: set.weight,
            reps: set.reps,
            notes: previousNotes,
          })
          .eq('id', set.id);
        if (updError) {
          console.error('[Supabase] Error updating set:', updError.message);
        }
      }
    }

    return true;
  } catch (err) {
    console.error('[Supabase] Unexpected error saving sets:', err);
    return false;
  }
}

/**
 * Insert or update a single exercise set.
 * Returns the real DB id (important after inserts so local state stays in sync).
 */
export async function upsertSingleSet(
  exerciseId: string,
  set: ExerciseSet,
): Promise<{ success: boolean; savedId: string }> {
  if (!isSupabaseConfigured) return { success: true, savedId: set.id };

  const isNew = set.id.startsWith('new-');

  try {
    if (isNew) {
      const { data, error } = await supabase
        .from('exercise_sets')
        .insert({
          exercise_id: exerciseId,
          set_number: set.setNumber,
          weight: set.weight,
          reps: set.reps,
          notes: set.previous,
        })
        .select('id')
        .single();

      if (error) {
        console.error('[Supabase] Error inserting set:', error.message);
        return { success: false, savedId: set.id };
      }
      return { success: true, savedId: data.id };
    } else {
      const { error } = await supabase
        .from('exercise_sets')
        .update({
          weight: set.weight,
          reps: set.reps,
          notes: set.previous,
        })
        .eq('id', set.id);

      if (error) {
        console.error('[Supabase] Error updating set:', error.message);
        return { success: false, savedId: set.id };
      }
      return { success: true, savedId: set.id };
    }
  } catch (err) {
    console.error('[Supabase] Unexpected error upserting set:', err);
    return { success: false, savedId: set.id };
  }
}

/**
 * Insert-or-update a set by (exercise_id, set_number), the table's unique key.
 * Used when syncing offline saves: if a previous attempt reached the server but the
 * reply was lost, retrying updates that row instead of failing on the unique constraint.
 */
export async function upsertSetByNumber(
  exerciseId: string,
  set: ExerciseSet,
): Promise<{ success: boolean; savedId: string }> {
  if (!isSupabaseConfigured) return { success: true, savedId: set.id };

  try {
    const { data, error } = await supabase
      .from('exercise_sets')
      .upsert(
        {
          exercise_id: exerciseId,
          set_number: set.setNumber,
          weight: set.weight,
          reps: set.reps,
          notes: set.previous,
        },
        { onConflict: 'exercise_id,set_number' },
      )
      .select('id')
      .single();

    if (error) {
      console.error('[Supabase] Error upserting set by number:', error.message);
      return { success: false, savedId: set.id };
    }
    return { success: true, savedId: data.id };
  } catch (err) {
    console.error('[Supabase] Unexpected error upserting set by number:', err);
    return { success: false, savedId: set.id };
  }
}

/**
 * Delete a single exercise set by its DB id.
 */
export async function deleteSingleSet(setId: string): Promise<boolean> {
  if (!isSupabaseConfigured) return true;

  try {
    const { error } = await supabase
      .from('exercise_sets')
      .delete()
      .eq('id', setId);

    if (error) {
      console.error('[Supabase] Error deleting set:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase] Unexpected error deleting set:', err);
    return false;
  }
}

/**
 * Make the server match one routine (day, muscle groups, exercises; sets are separate).
 * Used by the offline queue for both creating and editing. Every row is written with an id
 * (`ids` maps phone-made 'wd-'/'mg-'/'ex-' ids to UUIDs chosen on the phone) as an upsert
 * on that id, so retrying after a lost reply updates the same rows instead of duplicating them.
 * Muscle groups / exercises no longer in the routine are deleted (their sets cascade).
 * Returns false on any error; the queue retries later.
 */
export async function syncWorkoutDay(day: WorkoutDay, ids: Record<string, string>): Promise<boolean> {
  if (!isSupabaseConfigured) return true;
  const rid = (id: string) => ids[id] ?? id;

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id;
    if (!userId) {
      console.error('[Supabase] Cannot sync workout day: not signed in.');
      return false;
    }
    const dayId = rid(day.id);

    const { error: wdError } = await supabase
      .from('workout_days')
      .upsert({ id: dayId, user_id: userId, name: day.name, notes: day.note }, { onConflict: 'id' });
    if (wdError) {
      console.error('[Supabase] Error syncing workout day:', wdError.message);
      return false;
    }

    // Muscle groups: delete the ones that were removed, then upsert the rest.
    const mgRows = day.muscleGroups.map((mg, position) => ({
      id: rid(mg.id),
      workout_day_id: dayId,
      name: mg.name,
      position,
    }));
    const keepMg = new Set(mgRows.map((r) => r.id));
    const { data: existingMgs, error: mgListError } = await supabase
      .from('muscle_groups')
      .select('id')
      .eq('workout_day_id', dayId);
    if (mgListError) {
      console.error('[Supabase] Error listing muscle groups:', mgListError.message);
      return false;
    }
    const goneMg = (existingMgs || []).map((m: any) => m.id).filter((id: string) => !keepMg.has(id));
    if (goneMg.length > 0) {
      const { error } = await supabase.from('muscle_groups').delete().in('id', goneMg);
      if (error) {
        console.error('[Supabase] Error deleting muscle groups:', error.message);
        return false;
      }
    }
    if (mgRows.length > 0) {
      const { error } = await supabase.from('muscle_groups').upsert(mgRows, { onConflict: 'id' });
      if (error) {
        console.error('[Supabase] Error syncing muscle groups:', error.message);
        return false;
      }
    }

    // Exercises: same, across all of this day's muscle groups.
    const exRows = day.muscleGroups.flatMap((mg) =>
      mg.exercises.map((ex, position) => ({
        id: rid(ex.id),
        muscle_group_id: rid(mg.id),
        name: ex.name,
        notes: ex.prescription,
        position,
      }))
    );
    const keepEx = new Set(exRows.map((r) => r.id));
    if (keepMg.size > 0) {
      const { data: existingExs, error: exListError } = await supabase
        .from('exercises')
        .select('id')
        .in('muscle_group_id', [...keepMg]);
      if (exListError) {
        console.error('[Supabase] Error listing exercises:', exListError.message);
        return false;
      }
      const goneEx = (existingExs || []).map((e: any) => e.id).filter((id: string) => !keepEx.has(id));
      if (goneEx.length > 0) {
        const { error } = await supabase.from('exercises').delete().in('id', goneEx);
        if (error) {
          console.error('[Supabase] Error deleting exercises:', error.message);
          return false;
        }
      }
    }
    if (exRows.length > 0) {
      const { error } = await supabase.from('exercises').upsert(exRows, { onConflict: 'id' });
      if (error) {
        console.error('[Supabase] Error syncing exercises:', error.message);
        return false;
      }
    }
    return true;
  } catch (err) {
    console.error('[Supabase] Unexpected error syncing workout day:', err);
    return false;
  }
}

/**
 * Update an existing workout day structure (name, notes, muscle groups & exercises).
 */
export async function updateWorkoutDay(day: WorkoutDay): Promise<boolean> {
  if (!isSupabaseConfigured) return true;

  try {
    // 1. Update workout_days table
    const { error: wdError } = await supabase
      .from('workout_days')
      .update({
        name: day.name,
        notes: day.note,
      })
      .eq('id', day.id);

    if (wdError) {
      console.error('[Supabase] Error updating workout day:', wdError.message);
      return false;
    }

    // 2. Fetch existing muscle groups for this workout day
    const { data: existingMgs } = await supabase
      .from('muscle_groups')
      .select('id, name')
      .eq('workout_day_id', day.id);

    const currentMgIds = (existingMgs || []).map((m: any) => m.id);
    const updatedMgIds = new Set(day.muscleGroups.map((m) => m.id).filter((id) => !id.startsWith('mg-')));

    // Delete removed muscle groups
    const deletedMgIds = currentMgIds.filter((id) => !updatedMgIds.has(id));
    if (deletedMgIds.length > 0) {
      await supabase.from('muscle_groups').delete().in('id', deletedMgIds);
    }

    // Upsert muscle groups and exercises
    for (let mgIdx = 0; mgIdx < day.muscleGroups.length; mgIdx++) {
      const mg = day.muscleGroups[mgIdx];
      let mgId = mg.id;

      if (mg.id.startsWith('mg-')) {
        // Insert new muscle group
        const { data: newMg, error: newMgErr } = await supabase
          .from('muscle_groups')
          .insert({
            workout_day_id: day.id,
            name: mg.name,
            position: mgIdx,
          })
          .select('id')
          .single();

        if (newMgErr || !newMg) continue;
        mgId = newMg.id;
      } else {
        // Update existing muscle group
        await supabase
          .from('muscle_groups')
          .update({ name: mg.name, position: mgIdx })
          .eq('id', mgId);
      }

      // Handle exercises inside this muscle group
      const { data: existingExs } = await supabase
        .from('exercises')
        .select('id')
        .eq('muscle_group_id', mgId);

      const currentExIds = (existingExs || []).map((e: any) => e.id);
      const updatedExIds = new Set(mg.exercises.map((e) => e.id).filter((id) => !id.startsWith('ex-')));

      // Delete removed exercises
      const deletedExIds = currentExIds.filter((id) => !updatedExIds.has(id));
      if (deletedExIds.length > 0) {
        await supabase.from('exercises').delete().in('id', deletedExIds);
      }

      // Upsert exercises
      for (let exIdx = 0; exIdx < mg.exercises.length; exIdx++) {
        const ex = mg.exercises[exIdx];
        if (ex.id.startsWith('ex-')) {
          // Insert new exercise
          await supabase.from('exercises').insert({
            muscle_group_id: mgId,
            name: ex.name,
            notes: ex.prescription,
            position: exIdx,
          });
        } else {
          // Update existing exercise
          await supabase
            .from('exercises')
            .update({
              name: ex.name,
              notes: ex.prescription,
              position: exIdx,
            })
            .eq('id', ex.id);
        }
      }
    }

    return true;
  } catch (err) {
    console.error('[Supabase] Unexpected error updating workout day:', err);
    return false;
  }
}

/**
 * Fetch all workout improvements (commits) logged by the user,
 * ordered by logged_at descending.
 */
export async function fetchImprovements(): Promise<any[]> {
  return (await fetchImprovementsOrNull()) ?? [];
}

/** fetchImprovements, but null when the request failed (so a cached copy can be shown). */
export async function fetchImprovementsOrNull(): Promise<any[] | null> {
  if (!isSupabaseConfigured) return [];

  try {
    const { data, error } = await supabase
      .from('workout_improvements')
      .select(`
        id,
        exercise_id,
        set_id,
        weight,
        reps,
        logged_at,
        exercises (
          name
        )
      `)
      .order('logged_at', { ascending: false });

    if (error) {
      console.error('[Supabase] Error fetching improvements:', error.message);
      return null;
    }
    return data || [];
  } catch (err) {
    console.error('[Supabase] Unexpected error fetching improvements:', err);
    return null;
  }
}

/**
 * Record a logged set in set_logs (history for progress charts and PRs).
 * One row per set per local day: the first save inserts, later saves that day
 * (typo fixes) update it, so corrections don't show up as extra history.
 * Needs migration 001_set_logs.sql; fails quietly (returns false) until it is applied.
 */
export async function logSet(entry: {
  exerciseId: string;
  setId: string;
  setNumber: number;
  weight: number;
  reps: number;
  loggedAt?: string; // ISO; set when an offline save syncs later, so the log keeps the real day
}): Promise<boolean> {
  if (!isSupabaseConfigured) return true;

  try {
    const when = entry.loggedAt ? new Date(entry.loggedAt) : new Date();
    const startOfDay = new Date(when);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(startOfDay);
    endOfDay.setDate(endOfDay.getDate() + 1);

    const { data: existing, error: findError } = await supabase
      .from('set_logs')
      .select('id')
      .eq('set_id', entry.setId)
      .gte('logged_at', startOfDay.toISOString())
      .lt('logged_at', endOfDay.toISOString())
      .limit(1);

    if (findError) {
      console.error('[Supabase] Error finding set log:', findError.message);
      return false;
    }

    if (existing && existing.length > 0) {
      const { error } = await supabase
        .from('set_logs')
        .update({ weight: entry.weight, reps: entry.reps })
        .eq('id', existing[0].id);
      if (error) {
        console.error('[Supabase] Error updating set log:', error.message);
        return false;
      }
      return true;
    }

    const { error } = await supabase.from('set_logs').insert({
      exercise_id: entry.exerciseId,
      set_id: entry.setId,
      set_number: entry.setNumber,
      weight: entry.weight,
      reps: entry.reps,
      ...(entry.loggedAt ? { logged_at: entry.loggedAt } : {}),
    });
    if (error) {
      console.error('[Supabase] Error inserting set log:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Supabase] Unexpected error logging set:', err);
    return false;
  }
}

/**
 * Fetch the user's set history, oldest first. Optionally only for some exercises.
 */
export async function fetchSetLogs(exerciseIds?: string[]): Promise<SetLog[]> {
  return (await fetchSetLogsOrNull(exerciseIds)) ?? [];
}

/** fetchSetLogs, but null when the request failed (so a cached copy can be shown). */
export async function fetchSetLogsOrNull(exerciseIds?: string[]): Promise<SetLog[] | null> {
  if (!isSupabaseConfigured) return [];
  if (exerciseIds && exerciseIds.length === 0) return [];

  try {
    let query = supabase
      .from('set_logs')
      .select(`
        id,
        exercise_id,
        set_id,
        set_number,
        weight,
        reps,
        logged_at,
        exercises (
          name
        )
      `)
      .order('logged_at', { ascending: true })
      .order('id', { ascending: true });

    if (exerciseIds) query = query.in('exercise_id', exerciseIds);

    const pageSize = 500;
    const rows: NonNullable<Awaited<typeof query>['data']> = [];
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await query.range(offset, offset + pageSize - 1);
      if (error) {
        console.error('[Supabase] Error fetching set logs:', error.message);
        return null;
      }
      if (!data?.length) break;
      rows.push(...data);
      if (data.length < pageSize) break;
    }
    return rows.map((row: any) => ({
      id: row.id,
      exerciseId: row.exercise_id,
      exerciseName: row.exercises?.name ?? null,
      setId: row.set_id,
      setNumber: row.set_number,
      weight: row.weight !== null ? Number(row.weight) : null,
      reps: row.reps,
      loggedAt: row.logged_at,
    }));
  } catch (err) {
    console.error('[Supabase] Unexpected error fetching set logs:', err);
    return null;
  }
}
