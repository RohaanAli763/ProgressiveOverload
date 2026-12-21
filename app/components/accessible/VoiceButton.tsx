import { useTheme, themed } from '../../accessibility/A11yContext';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { abortListening, speak, startListening, stopListening } from '../../input/speech';
import { triggerHaptic } from '../../input/haptics';
import { MIN_TOUCH_TARGET } from '../../theme/tokens';

// Show and speak recognized values so the same input works with or without looking at the screen.
export default function VoiceButton<Command extends { kind: string }>({
  parse,
  help,
  contextualStrings,
  onCommand,
  highContrast,
}: {
  parse: (text: string) => Command;
  help: string;
  contextualStrings?: string[];
  onCommand: (cmd: Command) => string;
  highContrast: boolean;
}) {
  const theme = useTheme();
  const styles = useStyles();
  const [listening, setListening] = useState(false);
  const [live, setLive] = useState('');
  const [message, setMessage] = useState(help);
  const latestCommand = useRef(onCommand);
  useEffect(() => {
    latestCommand.current = onCommand;
  }, [onCommand]);

  // Stop the mic if the sheet closes mid-sentence.
  useEffect(() => () => abortListening(), []);

  const handleFinal = (text: string) => {
    setLive('');
    const cmd = parse(text);
    if (cmd.kind === 'unknown') {
      triggerHaptic('error');
      setMessage(text ? `Heard "${text}". ${help}` : help);
      speak(help);
      return;
    }
    triggerHaptic('tick');
    const reply = latestCommand.current(cmd);
    setMessage(`Heard "${text}" → ${reply}`);
    speak(reply);
  };

  const toggle = async () => {
    if (listening) {
      stopListening();
      return;
    }
    setLive('');
    setMessage('Listening…');
    const ok = await startListening({
      onPartial: setLive,
      onFinal: handleFinal,
      onError: (msg) => {
        triggerHaptic('error');
        setMessage(msg);
      },
      onEnd: () => setListening(false),
    }, contextualStrings);
    setListening(ok);
  };

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityLabel={listening ? 'Stop listening' : 'Voice input'}
        accessibilityHint={help}
        accessibilityState={{ busy: listening }}
        style={({ pressed }) => [
          styles.btn,
          highContrast && styles.btnHC,
          listening && styles.btnListening,
          pressed && styles.pressed,
        ]}
      >
        <MaterialIcons name={listening ? 'stop' : 'mic'} size={24} color={listening ? '#FFFFFF' : theme.accent} />
        <Text style={[styles.btnText, listening && styles.btnTextListening]} numberOfLines={1}>
          {listening ? 'LISTENING… TAP TO STOP' : 'SAY IT'}
        </Text>
      </Pressable>
      <Text
        style={[styles.message, highContrast && styles.messageHC]}
        numberOfLines={2}
        accessibilityLiveRegion="polite"
      >
        {live ? `"${live}"` : message}
      </Text>
    </View>
  );
}

const useStyles = themed(theme => StyleSheet.create({
  wrap: { gap: 6 },
  btn: {
    minHeight: MIN_TOUCH_TARGET + 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: theme.tint,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnHC: { backgroundColor: theme.bg, borderColor: 'transparent'},
  btnListening: { backgroundColor: '#d70015', borderColor: 'transparent'},
  btnText: { color: theme.accent, fontSize: 14, fontFamily: 'Montserrat_800ExtraBold', letterSpacing: 0.8 },
  btnTextListening: { color: '#FFFFFF' },
  message: { color: theme.muted, fontSize: 13, fontFamily: 'Inter_400Regular', textAlign: 'center', lineHeight: 19 },
  messageHC: { color: '#d0d7de' },
  pressed: { opacity: 0.75 },
}));
