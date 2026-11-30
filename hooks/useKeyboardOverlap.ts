import { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, KeyboardEvent, Platform, View } from "react-native";

/**
 * How many pixels of `ref` the keyboard is covering right now.
 *
 * Android (edge-to-edge) and iOS do NOT always shrink the screen when the
 * keyboard opens, so `KeyboardAvoidingView behavior={undefined}` leaves the
 * text box hidden. Measuring the real overlap works in both cases and never
 * double-counts when the OS already resized the window.
 */
export function useKeyboardOverlap() {
  const ref = useRef<View>(null);
  const [overlap, setOverlap] = useState(0);
  const [keyboardTop, setKeyboardTop] = useState<number | null>(null);

  useEffect(() => {
    const showEvt = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

    const onShow = (e: KeyboardEvent) => {
      const top = e.endCoordinates.screenY;
      setKeyboardTop(top);
      ref.current?.measureInWindow((_x, y, _w, h) => {
        // overlap of this view's bottom edge with the keyboard
        setOverlap(Math.max(0, Math.round(y + h - top)));
      });
    };
    const onHide = () => {
      setOverlap(0);
      setKeyboardTop(null);
    };

    const a = Keyboard.addListener(showEvt, onShow);
    const b = Keyboard.addListener(hideEvt, onHide);
    return () => {
      a.remove();
      b.remove();
    };
  }, []);

  return { ref, overlap, keyboardTop };
}
