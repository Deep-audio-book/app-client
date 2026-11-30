import React, { useCallback, useEffect, useRef } from "react";
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  ScrollViewProps,
  TextInput,
  View,
} from "react-native";

import { useKeyboardOverlap } from "@/hooks/useKeyboardOverlap";

const MARGIN = 24; // breathing room between the text box and the keyboard

/**
 * ScrollView that keeps the focused TextInput visible above the keyboard.
 *  - adds bottom space equal to what the keyboard covers (so the form can scroll up)
 *  - scrolls the focused field into view when the keyboard opens
 *  - follows the focus when the user taps "next" to another field
 *  - tapping outside / dragging closes the keyboard
 */
export default function KeyboardAwareScrollView({
  children,
  contentContainerStyle,
  onScroll,
  ...rest
}: ScrollViewProps) {
  const scrollRef = useRef<ScrollView>(null);
  const scrollY = useRef(0);
  const { ref: wrapRef, overlap, keyboardTop } = useKeyboardOverlap();

  const revealFocusedInput = useCallback(() => {
    if (keyboardTop == null) return;
    const focused = (TextInput as any).State?.currentlyFocusedInput?.();
    if (!focused?.measureInWindow) return;
    focused.measureInWindow((_x: number, y: number, _w: number, h: number) => {
      const bottom = y + h;
      const limit = keyboardTop - MARGIN;
      if (bottom > limit) {
        scrollRef.current?.scrollTo({ y: scrollY.current + (bottom - limit), animated: true });
      }
    });
  }, [keyboardTop]);

  // keyboard just opened (extra padding needs one frame to lay out)
  useEffect(() => {
    if (keyboardTop == null) return;
    const id = setTimeout(revealFocusedInput, 60);
    return () => clearTimeout(id);
  }, [keyboardTop, overlap, revealFocusedInput]);

  // user moved to another field while the keyboard stays open
  useEffect(() => {
    if (keyboardTop == null) return;
    let last: unknown = null;
    const id = setInterval(() => {
      const now = (TextInput as any).State?.currentlyFocusedInput?.();
      if (now && now !== last) {
        last = now;
        revealFocusedInput();
      }
    }, 200);
    return () => clearInterval(id);
  }, [keyboardTop, revealFocusedInput]);

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    scrollY.current = e.nativeEvent.contentOffset.y;
    onScroll?.(e);
  };

  return (
    <View ref={wrapRef} style={{ flex: 1 }} collapsable={false}>
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        {...rest}
        onScroll={handleScroll}
        contentContainerStyle={contentContainerStyle}
      >
        {children}
        {/* space so the last field can scroll above the keyboard */}
        <View style={{ height: overlap }} />
      </ScrollView>
    </View>
  );
}
