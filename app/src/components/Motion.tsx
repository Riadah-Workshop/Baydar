// Gentle motion for the website: things fade in as you reach them, cards lift under the mouse,
// numbers count up once. No endless loops, nothing flashes, and nothing moves at all when the
// device asks for reduced motion. Built on React Native's Animated, so it needs no extra package.
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, Text, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

let reduced: boolean | null = null;
export function useReducedMotion() {
  const [r, setR] = useState(reduced ?? false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { reduced = v; if (alive) setR(v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => { reduced = v; setR(v); });
    return () => { alive = false; sub.remove(); };
  }, []);
  return r;
}

/** Calls back once when the element first scrolls into view (always at once off the web). */
function useInView(ref: React.RefObject<unknown>, onSeen: () => void) {
  const cb = useRef(onSeen);
  useEffect(() => { cb.current = onSeen; });
  useEffect(() => {
    const node = ref.current as Element | null;
    if (Platform.OS !== 'web' || typeof IntersectionObserver === 'undefined' || !node || !(node instanceof Element)) { cb.current(); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { cb.current(); io.disconnect(); } }, { threshold: 0.15 });
    io.observe(node);
    return () => io.disconnect();
  }, [ref]);
}

const ease = Easing.out(Easing.cubic);

/** Fades and slides up a little when it comes into view. `delay` staggers items in a row. */
export function Reveal({ children, delay = 0, distance = 18, style }: { children: React.ReactNode; delay?: number; distance?: number; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const v = useState(() => new Animated.Value(0))[0];
  const ref = useRef<React.ComponentRef<typeof Animated.View>>(null);
  useInView(ref, () => {
    Animated.timing(v, { toValue: 1, duration: still ? 0 : 520, delay: still ? 0 : delay, easing: ease, useNativeDriver: Platform.OS !== 'web' }).start();
  });
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [still ? 0 : distance, 0] });
  return <Animated.View ref={ref} style={[style, { opacity: still ? 1 : v, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

/** A card that rises slightly and gains a soft shadow under the mouse or finger. */
export function LiftCard({ children, style, onPress, accessibilityLabel }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string }) {
  const still = useReducedMotion();
  const v = useState(() => new Animated.Value(0))[0];
  const to = (x: number) => Animated.timing(v, { toValue: x, duration: still ? 0 : 180, easing: ease, useNativeDriver: false }).start();
  return (
    <Pressable onHoverIn={() => to(1)} onHoverOut={() => to(0)} onPressIn={() => to(1)} onPressOut={() => to(0)} onPress={onPress}
      accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={accessibilityLabel} style={{ flexGrow: 1 }}>
      <Animated.View style={[style, {
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) }],
        shadowColor: '#1F4D3A', shadowOpacity: v.interpolate({ inputRange: [0, 1], outputRange: [0, 0.16] }) as unknown as number,
        shadowRadius: 16, shadowOffset: { width: 0, height: 8 },
      }]}>{children}</Animated.View>
    </Pressable>
  );
}

/** Counts from 0 to `to` once, when it comes into view. */
export function CountUp({ to, style, format = (n) => Math.round(n).toLocaleString('ar'), duration = 1100 }: {
  to: number; style?: StyleProp<TextStyle>; format?: (n: number) => string; duration?: number;
}) {
  const still = useReducedMotion();
  const [n, setN] = useState(0);
  const ref = useRef<React.ComponentRef<typeof Text>>(null);
  const shown = still ? to : n;
  useInView(ref, () => {
    if (still) return;
    const start = Date.now();
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / duration);
      setN(to * (1 - Math.pow(1 - t, 3)));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  return <Text ref={ref} style={style}>{format(shown)}</Text>;
}

/** Pops in with a little overshoot (icons, badges). */
export function Pop({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const still = useReducedMotion();
  const v = useState(() => new Animated.Value(still ? 1 : 0))[0];
  const ref = useRef<React.ComponentRef<typeof Animated.View>>(null);
  useInView(ref, () => {
    Animated.spring(v, { toValue: 1, delay: still ? 0 : delay, friction: 6, tension: 80, useNativeDriver: Platform.OS !== 'web' }).start();
  });
  return <Animated.View ref={ref} style={{ opacity: v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }}>{children}</Animated.View>;
}

/** Fades content when it changes (for example the currency when the country changes). */
export function Crossfade({ k, children }: { k: string; children: React.ReactNode }) {
  const still = useReducedMotion();
  const v = useState(() => new Animated.Value(1))[0];
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (still) return;
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 360, easing: ease, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [k, still, v]);
  return <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }}>{children}</Animated.View>;
}
