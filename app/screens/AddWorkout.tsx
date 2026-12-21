import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import type { WorkoutDay, MuscleGroup, Exercise } from './Home';
import { GlassButton, GlassCard, GlassIconButton, GlassPressable, Sheen } from '../components/ui/Glass';
import { muscleIds, muscleNames, type Muscle } from '../components/anatomy/statusData';
import { muscleForGroupName } from '../lib/statusProgress';
import { useA11y, useTheme, themed } from '../accessibility/A11yContext';
import { radii, typography } from '../theme/glass';
import { createUndoStack } from '../lib/undoStack';
import { announceUndo, useShakeUndo } from '../input/useShakeUndo';

interface AddWorkoutProps {
  initialWorkoutDay?: WorkoutDay | null;
  onBack: () => void;
  onSave: (day: WorkoutDay) => Promise<boolean | void> | void;
  existingNames?: string[]; // other routines' names (the database needs them to be unique)
}

const groupOptions = [...muscleIds].sort((a, b) => muscleNames[a].localeCompare(muscleNames[b]));

export default function AddWorkout({ initialWorkoutDay, onBack, onSave, existingNames = [] }: AddWorkoutProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const { colors: palette } = useA11y();
  const [name, setName] = useState(initialWorkoutDay?.name ?? '');
  const [note, setNote] = useState(initialWorkoutDay?.note ?? '');
  const [isSaving, setIsSaving] = useState(false);
  
  const [muscleGroups, setMuscleGroups] = useState<MuscleGroup[]>(
    initialWorkoutDay?.muscleGroups ?? []
  );

  // Exercise Modal State
  // Removed muscle groups and exercises, newest last. Shaking the phone puts the latest one back.
  const [undoStack] = useState(() => createUndoStack());
  useShakeUndo(() => {
    const label = undoStack.undoLatest();
    if (!label) return false;
    announceUndo(label);
    return true;
  });

  const [isExModalVisible, setIsExModalVisible] = useState(false);
  const [editingMgId, setEditingMgId] = useState<string | null>(null);
  const [editingExId, setEditingExId] = useState<string | null>(null);
  const [modalExName, setModalExName] = useState('');
  const [modalExPresc, setModalExPresc] = useState('');

  // Muscle Group Modal State
  const [isMgModalVisible, setIsMgModalVisible] = useState(false);
  const [editingMgIdForName, setEditingMgIdForName] = useState<string | null>(null);
  const [selectedMuscle, setSelectedMuscle] = useState<Muscle | null>(null);
  const groupBeingEdited = muscleGroups.find((mg) => mg.id === editingMgIdForName);
  const takenMuscles = new Set(muscleGroups.filter((mg) => mg.id !== editingMgIdForName)
    .map((mg) => muscleForGroupName(mg.name)));

  // Open modal to Add Muscle Group
  const openAddMgModal = () => {
    Keyboard.dismiss();
    setEditingMgIdForName(null);
    setSelectedMuscle(null);
    setIsMgModalVisible(true);
  };

  // Open modal to Edit Muscle Group Name
  const openEditMgModal = (mg: MuscleGroup) => {
    Keyboard.dismiss();
    setEditingMgIdForName(mg.id);
    setSelectedMuscle(muscleForGroupName(mg.name) ?? null);
    setIsMgModalVisible(true);
  };

  // Save Muscle Group Name (Add or Edit)
  const saveMuscleGroup = () => {
    if (!selectedMuscle || takenMuscles.has(selectedMuscle)) return;
    const groupName = muscleNames[selectedMuscle];

    if (editingMgIdForName) {
      // Edit Mode
      setMuscleGroups((prev) =>
        prev.map((mg) =>
          mg.id === editingMgIdForName ? { ...mg, name: groupName } : mg
        )
      );
    } else {
      // Add Mode
      const newMgId = `mg-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
      setMuscleGroups((prev) => [
        ...prev,
        {
          id: newMgId,
          name: groupName,
          exercises: [],
        },
      ]);
    }

    setIsMgModalVisible(false);
  };

  // Remove Muscle Group
  const removeMuscleGroup = (mgId: string) => {
    Alert.alert(
      'Delete Muscle Group',
      'Are you sure you want to delete this muscle group and all its exercises?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            const index = muscleGroups.findIndex((mg) => mg.id === mgId);
            const removed = muscleGroups[index];
            setMuscleGroups((prev) => prev.filter((mg) => mg.id !== mgId));
            if (!removed) return;
            undoStack.push({
              label: `Restored ${removed.name.trim() || 'muscle group'}`,
              undo: () => {
                setMuscleGroups((prev) => {
                  if (prev.some((mg) => mg.id === removed.id)) return prev;
                  const next = [...prev];
                  next.splice(Math.min(index, next.length), 0, removed);
                  return next;
                });
                return true;
              },
            });
          },
        },
      ]
    );
  };

  // Open modal to Add Exercise
  const openAddExerciseModal = (mgId: string) => {
    setEditingMgId(mgId);
    setEditingExId(null);
    setModalExName('');
    setModalExPresc('');
    setIsExModalVisible(true);
  };

  // Open modal to Edit Exercise
  const openEditExerciseModal = (mgId: string, ex: Exercise) => {
    setEditingMgId(mgId);
    setEditingExId(ex.id);
    setModalExName(ex.name);
    setModalExPresc(ex.prescription);
    setIsExModalVisible(true);
  };

  // Save Exercise (Add or Edit)
  const saveExercise = () => {
    if (!modalExName.trim()) {
      Alert.alert('Validation Error', 'Please enter an exercise name.');
      return;
    }

    if (!editingMgId) return;

    setMuscleGroups((prev) =>
      prev.map((mg) => {
        if (mg.id !== editingMgId) return mg;

        if (editingExId) {
          // Edit Mode
          return {
            ...mg,
            exercises: mg.exercises.map((ex) =>
              ex.id === editingExId
                ? { ...ex, name: modalExName.trim(), prescription: modalExPresc.trim() }
                : ex
            ),
          };
        } else {
          // Add Mode
          const newExId = `ex-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
          return {
            ...mg,
            exercises: [
              ...mg.exercises,
              {
                id: newExId,
                name: modalExName.trim(),
                prescription: modalExPresc.trim(),
              },
            ],
          };
        }
      })
    );

    setIsExModalVisible(false);
  };

  // Remove Exercise
  const removeExercise = (mgId: string, exId: string) => {
    const group = muscleGroups.find((mg) => mg.id === mgId);
    const index = group ? group.exercises.findIndex((ex) => ex.id === exId) : -1;
    const removed = group && index !== -1 ? group.exercises[index] : null;
    if (removed) {
      undoStack.push({
        label: `Restored ${removed.name.trim() || 'exercise'}`,
        undo: () => {
          setMuscleGroups((prev) =>
            prev.map((mg) => {
              if (mg.id !== mgId || mg.exercises.some((ex) => ex.id === removed.id)) return mg;
              const exercises = [...mg.exercises];
              exercises.splice(Math.min(index, exercises.length), 0, removed);
              return { ...mg, exercises };
            })
          );
          return true;
        },
      });
    }
    setMuscleGroups((prev) =>
      prev.map((mg) => {
        if (mg.id !== mgId) return mg;
        return {
          ...mg,
          exercises: mg.exercises.filter((ex) => ex.id !== exId),
        };
      })
    );
  };

  // Validate and Submit
  const handleSave = async () => {
    if (isSaving) return;

    if (!name.trim()) {
      Alert.alert('Validation Error', 'Please enter a workout day name.');
      return;
    }

    if (muscleGroups.length === 0) {
      Alert.alert('Validation Error', 'Please add at least one muscle group.');
      return;
    }

    // Saving works offline, so the database's unique names are checked here instead.
    const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
    if (existingNames.some((n) => sameName(n, name))) {
      Alert.alert('Name taken', `You already have a routine called "${name.trim()}". Pick another name.`);
      return;
    }
    const dupGroup = muscleGroups.find((mg, i) => muscleGroups.findIndex((o) => sameName(o.name, mg.name)) !== i);
    if (dupGroup) {
      Alert.alert('Validation Error', `Two muscle groups are called "${dupGroup.name.trim()}". Rename one.`);
      return;
    }
    for (const mg of muscleGroups) {
      const dupEx = mg.exercises.find((ex, i) => mg.exercises.findIndex((o) => sameName(o.name, ex.name)) !== i);
      if (dupEx) {
        Alert.alert('Validation Error', `"${mg.name.trim()}" has two exercises called "${dupEx.name.trim()}". Rename one.`);
        return;
      }
    }

    for (const mg of muscleGroups) {
      if (!mg.name.trim()) {
        Alert.alert('Validation Error', 'Please name all muscle groups.');
        return;
      }
      if (mg.exercises.length === 0) {
        Alert.alert(
          'Validation Error',
          `Please add at least one exercise to the "${mg.name}" group.`
        );
        return;
      }
    }

    const newRoutine: WorkoutDay = {
      id: initialWorkoutDay?.id ?? `wd-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
      name: name.trim(),
      note: note.trim(),
      muscleGroups: muscleGroups.map((mg) => ({
        ...mg,
        name: mg.name.trim(),
        exercises: mg.exercises.map((ex) => ({
          ...ex,
          name: ex.name.trim(),
          prescription: ex.prescription.trim(),
        })),
      })),
      icon: 'fitness-center',
    };

    setIsSaving(true);
    try {
      const result = await onSave(newRoutine);
      if (result === false) {
        Alert.alert('Save Error', 'Could not save this routine. Please try again.');
        setIsSaving(false);
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'An error occurred while saving.');
      setIsSaving(false);
    }
  };

  const editingMg = muscleGroups.find((mg) => mg.id === editingMgId);

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <GlassIconButton icon="arrow-back" tone="accent" onPress={onBack} disabled={isSaving} accessibilityLabel="Back" />
        <View style={{ flex: 1 }} />
        <GlassButton
          label="Save"
          icon="check"
          variant="primary"
          size="sm"
          onPress={handleSave}
          loading={isSaving}
          accessibilityLabel="Save workout day"
        />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.bigTitle} accessibilityRole="header">
          {initialWorkoutDay ? 'Edit routine' : 'New routine'}
        </Text>

        {/* Basic Info Card */}
        <GlassCard style={styles.infoCard}>
          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Routine name</Text>
            <TextInput
              style={styles.textInput}
              value={name}
              onChangeText={setName}
              placeholder="e.g. Push day"
              placeholderTextColor={theme.placeholder}
            />
          </View>

          <View style={styles.inputContainer}>
            <Text style={styles.inputLabel}>Notes (Optional)</Text>
            <TextInput
              style={[styles.textInput, styles.textArea]}
              value={note}
              onChangeText={setNote}
              placeholder="e.g. Pause at the bottom of each rep"
              placeholderTextColor={theme.placeholder}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
            />
          </View>
        </GlassCard>

        {/* Builder Header */}
        <View style={styles.builderHeader}>
          <View style={styles.builderTitleRow}>
            <View style={styles.builderIcon}>
              <MaterialIcons name="view-list" size={18} color={theme.accent} />
            </View>
            <Text style={styles.builderTitle} accessibilityRole="header">Muscle groups</Text>
          </View>
          <View style={styles.groupChip}>
            <Text style={styles.groupChipText}>
              {muscleGroups.length}
            </Text>
          </View>
        </View>

        {/* Empty State when no Muscle Groups are added */}
        {muscleGroups.length === 0 ? (
          <GlassPressable
            onPress={openAddMgModal}
            accessibilityRole="button"
            accessibilityLabel="Add a muscle group"
            style={styles.emptyState}
          >
            <View style={styles.emptyStateCircle}>
              <MaterialIcons name="add" size={28} color={theme.accent} />
            </View>
            <Text style={styles.emptyStateTitle}>Add a muscle group</Text>
            <Text style={styles.emptyStateSubtitle}>
              Choose a muscle, then add its exercises.
            </Text>
          </GlassPressable>
        ) : (
          /* Muscle Groups List */
          <View style={styles.muscleGroupsList}>
            {muscleGroups.map((mg) => (
              <GlassCard key={mg.id} style={styles.mgCard}>
                {/* Muscle Group Header */}
                <View style={styles.mgCardHeader}>
                  <Pressable
                    onPress={() => openEditMgModal(mg)}
                    accessibilityRole="button"
                    accessibilityLabel={`${mg.name}, rename muscle group`}
                    style={({ pressed }) => [styles.mgTitleRow, pressed && styles.mgTitleRowPressed]}
                  >
                    <View style={styles.mgIcon}>
                      <MaterialIcons name="fitness-center" size={16} color={theme.accent} />
                    </View>
                    <Text style={styles.mgNameText}>{mg.name}</Text>
                    <MaterialIcons name="edit" size={14} color={theme.muted} style={styles.editMgIcon} />
                  </Pressable>
                  <GlassIconButton
                    icon="delete-outline"
                    tone="clear"
                    size={40}
                    color={theme.danger}
                    onPress={() => removeMuscleGroup(mg.id)}
                    accessibilityLabel={`Delete muscle group ${mg.name}`}
                  />
                </View>

                {/* Exercises inside Muscle Group */}
                <View style={styles.exercisesList}>
                  {mg.exercises.map((ex) => (
                    <Pressable
                      key={ex.id}
                      onPress={() => openEditExerciseModal(mg.id, ex)}
                      accessibilityRole="button"
                      accessibilityLabel={`${ex.name}${ex.prescription ? `, ${ex.prescription}` : ''}, edit exercise`}
                      style={({ pressed }) => [
                        styles.exerciseRow,
                        pressed && styles.exerciseRowPressed,
                      ]}
                    >
                      <View style={styles.exLeft}>
                        <MaterialIcons name="drag-indicator" size={18} color={theme.muted} />
                        <View style={styles.exNameContainer}>
                          <Text style={styles.exName}>{ex.name}</Text>
                          {!!ex.prescription && (
                            <Text style={styles.exPresc}>{ex.prescription}</Text>
                          )}
                        </View>
                      </View>
                      <Pressable
                        onPress={() => removeExercise(mg.id, ex.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove exercise ${ex.name}`}
                        style={({ pressed }) => [styles.removeExButton, pressed && styles.pressed]}
                        hitSlop={14}
                      >
                        <MaterialIcons name="close" size={18} color={theme.muted} />
                      </Pressable>
                    </Pressable>
                  ))}

                  {/* Add exercises hint */}
                  {mg.exercises.length === 0 && (
                    <Text style={styles.addExHint}>Add exercises to this muscle group</Text>
                  )}

                  {/* Add Exercise Button */}
                  <Pressable
                    onPress={() => openAddExerciseModal(mg.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Add exercise to ${mg.name}`}
                    style={({ pressed }) => [styles.addExButton, pressed && styles.pressed]}
                  >
                    <MaterialIcons name="add" size={18} color={theme.accent} />
                    <Text style={styles.addExText}>Add exercise</Text>
                  </Pressable>
                </View>
              </GlassCard>
            ))}
          </View>
        )}

        {muscleGroups.length > 0 && <GlassButton
          label="Add muscle group"
          icon="add-circle-outline"
          variant="glass"
          onPress={openAddMgModal}
          style={styles.addMgButton}
        />}

        {muscleGroups.length > 0 && <GlassButton
          label="Save routine"
          icon="check"
          variant="primary"
          size="lg"
          onPress={handleSave}
          loading={isSaving}
          style={styles.saveWorkoutDayButton}
          textStyle={styles.bigBtnText}
        />}
      </ScrollView>

      {/* Saving Overlay Indicator */}
      {isSaving && (
        <View style={styles.savingOverlay}>
          <GlassCard tone="strong" style={styles.savingCard}>
            <ActivityIndicator size="large" color={theme.accent} />
            <Text style={styles.savingText}>Saving workout...</Text>
          </GlassCard>
        </View>
      )}

      {/* Add/Edit Muscle Group Modal */}
      <Modal
        visible={isMgModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setIsMgModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={() => setIsMgModalVisible(false)}
          />

          <View style={[styles.modalContent, { backgroundColor: palette.surface }]} accessibilityViewIsModal>
            <Text style={styles.modalTitle} accessibilityRole="header">
              {editingMgIdForName ? 'Rename Muscle Group' : 'Add Muscle Group'}
            </Text>
            {groupBeingEdited && !muscleForGroupName(groupBeingEdited.name) && (
              <Text style={[typography.detail, { color: palette.muted }]}>Current group: {groupBeingEdited.name}</Text>
            )}
            <ScrollView style={[styles.groupPicker, { maxHeight: Math.min(336, height * 0.46) }]}
              nestedScrollEnabled accessibilityRole="radiogroup" accessibilityLabel="Muscle groups">
              {groupOptions.map((id) => {
                const disabled = takenMuscles.has(id);
                const selected = selectedMuscle === id;
                return (
                  <Pressable key={id} accessibilityRole="radio"
                    accessibilityLabel={disabled ? `${muscleNames[id]}, already added` : muscleNames[id]}
                    accessibilityState={{ checked: selected, disabled }} aria-checked={selected} disabled={disabled}
                    onPress={() => setSelectedMuscle(id)}
                    style={({ pressed }) => [styles.groupOption, selected && styles.groupOptionSelected, pressed && styles.pressed]}>
                    <Text style={[styles.groupOptionText, { color: disabled ? palette.muted : palette.text }]}>{muscleNames[id]}</Text>
                    {disabled ? <Text style={[typography.caption, { color: palette.muted }]}>Added</Text>
                      : selected ? <MaterialIcons name="check" size={22} color={theme.actionBright} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.modalActions}>
              <GlassButton label="Cancel" variant="glass" onPress={() => setIsMgModalVisible(false)} style={styles.modalBtn} />
              <GlassButton label="Done" icon="check" variant="primary" onPress={saveMuscleGroup}
                disabled={!selectedMuscle || takenMuscles.has(selectedMuscle)} style={styles.modalBtn} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Add/Edit Exercise Modal */}
      <Modal
        visible={isExModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setIsExModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}
          style={styles.modalOverlay}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 20 : 0}
        >
          {/* Backdrop — tap outside to close */}
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={() => {
              Keyboard.dismiss();
              setIsExModalVisible(false);
            }}
          />

          {/* Card — tap inside dismisses keyboard only */}
          <Pressable style={styles.modalContent} onPress={Keyboard.dismiss}>
            <Sheen radius={28} />
            <Text style={styles.modalTitle} accessibilityRole="header">
              {editingExId
                ? editingMg
                  ? `Edit Exercise for ${editingMg.name}`
                  : 'Edit Exercise'
                : editingMg
                  ? `Add Exercise for ${editingMg.name}`
                  : 'Add Exercise'}
            </Text>

            <View style={styles.modalInputGroup}>
              <Text style={styles.modalLabel}>Exercise Name</Text>
              <TextInput
                style={styles.modalInput}
                value={modalExName}
                onChangeText={setModalExName}
                placeholder="e.g. Barbell Bench Press"
                placeholderTextColor={theme.placeholder}
                autoFocus
              />
            </View>

            <View style={styles.modalInputGroup}>
              <Text style={styles.modalLabel}>Notes</Text>
              <TextInput
                style={[styles.modalInput, styles.modalTextArea]}
                value={modalExPresc}
                onChangeText={setModalExPresc}
                placeholder="Add a note for this exercise"
                placeholderTextColor={theme.placeholder}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />
            </View>

            <View style={styles.modalHintContainer}>
              <MaterialIcons name="info-outline" size={15} color={theme.muted} />
              <Text style={styles.modalHintText}>
                You can add weight and reps once you create the workout day.
              </Text>
            </View>

            <View style={styles.modalActions}>
              <GlassButton label="Cancel" variant="glass" onPress={() => setIsExModalVisible(false)} style={styles.modalBtn} />
              <GlassButton label="Done" icon="check" variant="primary" onPress={saveExercise} style={styles.modalBtn} />
            </View>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const useStyles = themed(theme => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    paddingBottom: 6,
    paddingHorizontal: 16,
    gap: 10,
  },
  headerTitle: {
    flex: 1,
    color: theme.text,
    fontSize: 16,
    fontFamily: 'Montserrat_800ExtraBold',
    textAlign: 'center',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 48,
  },
  eyebrow: {
    color: theme.muted,
    fontSize: 11,
    fontFamily: 'Montserrat_800ExtraBold',
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    marginLeft: 4,
  },
  bigTitle: {
    color: theme.text,
    fontSize: 32,
    lineHeight: 38,
    fontFamily: 'Montserrat_900Black',
    letterSpacing: -0.8,
    marginBottom: 16,
    marginLeft: 4,
  },
  infoCard: {
    padding: 16,
    gap: 14,
    marginBottom: 24,
  },
  inputContainer: {
    gap: 6,
  },
  inputLabel: {
    color: theme.muted,
    fontSize: 12,
    fontFamily: 'Montserrat_800ExtraBold',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginLeft: 4,
  },
  textInput: {
    backgroundColor: theme.raised,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 48,
    color: theme.text,
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
  },
  textArea: {
    height: 68,
    textAlignVertical: 'top',
  },
  modalTextArea: {
    height: 80,
    paddingTop: 10,
    textAlignVertical: 'top',
  },
  builderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  builderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  builderIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.tint,
  },
  builderTitle: {
    color: theme.text,
    fontSize: 18,
    fontFamily: 'Montserrat_800ExtraBold',
  },
  groupChip: {
    backgroundColor: theme.raised,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
  },
  groupChipText: {
    color: theme.muted,
    fontSize: 11,
    fontFamily: 'Montserrat_700Bold',
  },
  emptyState: {
    borderStyle: 'dashed',
    paddingVertical: 28,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyStateCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: theme.tint,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyStateTitle: {
    color: theme.text,
    fontSize: 16,
    fontFamily: 'Montserrat_800ExtraBold',
    marginBottom: 6,
  },
  emptyStateSubtitle: {
    color: theme.muted,
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    lineHeight: 19,
    maxWidth: 290,
  },
  muscleGroupsList: {
    gap: 14,
  },
  mgCard: {
    overflow: 'hidden',
  },
  mgCardHeader: {
    paddingLeft: 14,
    paddingRight: 8,
    paddingVertical: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: theme.raised,
  },
  mgTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
    minHeight: 48,
  },
  mgTitleRowPressed: {
    opacity: 0.7,
  },
  mgIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.tint,
  },
  mgNameText: {
    color: theme.text,
    fontSize: 17,
    fontFamily: 'Montserrat_800ExtraBold',
  },
  editMgIcon: {
    marginLeft: 2,
    opacity: 0.7,
  },
  exercisesList: {
    padding: 12,
    gap: 8,
  },
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingVertical: 8,
    paddingLeft: 10,
    paddingRight: 4,
    borderRadius: 16,
    backgroundColor: theme.raised,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  exerciseRowPressed: {
    backgroundColor: theme.tint,
  },
  exLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    marginRight: 8,
  },
  exNameContainer: {
    flex: 1,
    gap: 4,
  },
  exName: {
    color: theme.text,
    fontSize: 15,
    fontFamily: 'Montserrat_700Bold',
  },
  exPresc: {
    color: theme.muted,
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    lineHeight: 19,
  },
  removeExButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addExHint: {
    color: theme.muted,
    fontSize: 13,
    lineHeight: 19,
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    paddingVertical: 8,
  },
  addExButton: {
    alignSelf: 'flex-start',
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: theme.tint,
    borderWidth: 1,
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
  },
  addExText: {
    color: theme.accent,
    fontSize: 13,
    fontFamily: 'Montserrat_700Bold',
  },
  addMgButton: {
    marginTop: 16,
    borderStyle: 'dashed',
  },
  saveWorkoutDayButton: {
    marginTop: 24,
  },
  bigBtnText: { fontSize: 16, fontFamily: 'Montserrat_800ExtraBold', letterSpacing: 0.5 },
  pressed: {
    opacity: 0.75,
  },
  // Modal Styles (bottom sheets, in thumb reach)
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    marginHorizontal: 8,
    marginBottom: 8,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 28,
    padding: 20,
    gap: 16,
    overflow: 'hidden',
  },
  modalTitle: {
    color: theme.text,
    fontSize: 20,
    fontFamily: 'Montserrat_900Black',
    letterSpacing: -0.2,
  },
  modalInputGroup: {
    gap: 6,
  },
  modalLabel: {
    color: theme.muted,
    fontSize: 10,
    fontFamily: 'Montserrat_800ExtraBold',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginLeft: 4,
  },
  modalInput: {
    backgroundColor: theme.raised,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 48,
    color: theme.text,
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
  },
  modalHintContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.raised,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  modalHintText: {
    color: theme.muted,
    fontSize: 13,
    fontFamily: 'Inter_400Regular',
    flex: 1,
    lineHeight: 19,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  groupPicker: { flexGrow: 0, backgroundColor: theme.raised, borderRadius: radii.md },
  groupOption: { minHeight: 48, paddingHorizontal: 14, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  groupOptionSelected: { backgroundColor: theme.actionFill },
  groupOptionText: { ...typography.body, flex: 1 },
  modalBtn: { flex: 1 },
  savingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: theme.bg,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
  savingCard: {
    padding: 24,
    alignItems: 'center',
    gap: 14,
  },
  savingText: {
    color: theme.text,
    fontSize: 14,
    fontFamily: 'Montserrat_700Bold',
  },
}));
