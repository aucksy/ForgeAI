/**
 * R-908: the parts of the short "We've updated our terms" sheet (app/terms-changed.tsx). Built for this sheet only;
 * the join screen keeps JoinSharingBox and JoinAgreement as they are (a later card gives it the same short shape).
 * Words: shop/termsReask.ts REASK_WORDS. Every touch target is at least 44 dp; Learn more says open or closed;
 * the agree box is a real checkbox and offers the Terms and the Privacy notice as TalkBack actions.
 */
import type { ReactNode } from 'react';
import { Linking, Pressable, Switch, Text, View } from 'react-native';

import { tap } from '@/lib/haptics';
import { isLightLook } from '@/theme/brandTokens';
import { color, space, type } from '@/theme/tokens';

import { PRIVACY_URL, TERMS_URL } from './joinTerms';
import { REASK_WORDS, reaskAgreeLabel } from './termsReask';

/** Read when drawn: gym branding repaints the tokens. */
export const sheetText = () => ({ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 }) as const;

const openUrl = (url: string): void => {
  Linking.openURL(url).catch((e: unknown) => console.warn('[terms] could not open', url, e));
};

/** "Learn more" / "Show less": a text button with its open state, then what it opens. */
export function LearnMore({ about, open, onToggle, testID, children }: { about: string; open: boolean; onToggle: () => void; testID: string; children: ReactNode }) {
  const label = open ? REASK_WORDS.less : REASK_WORDS.more;
  return (
    <View>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${about}`}
        accessibilityState={{ expanded: open }}
        style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingRight: space.md }}
        testID={testID}
      >
        <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>{label}</Text>
      </Pressable>
      {open ? <View style={{ gap: space.xs, paddingBottom: space.xs }}>{children}</View> : null}
    </View>
  );
}

/** One line with a dot in front (the lists inside Learn more). */
export function Bullet({ children }: { children: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: space.sm }}>
      <Text style={sheetText()}>•</Text>
      <Text style={[sheetText(), { flex: 1 }]}>{children}</Text>
    </View>
  );
}

/** An optional feature: its name, its switch, and Learn more with what it shares. */
export function FeatureSwitch({
  id,
  title,
  more,
  value,
  disabled,
  onChange,
  open,
  onToggle,
}: {
  id: string;
  title: string;
  more: string;
  value: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
  open: boolean;
  onToggle: () => void;
}) {
  const light = isLightLook();
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 }}>
        <Text style={{ flex: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>{title}</Text>
        <Switch
          value={value}
          disabled={disabled}
          accessibilityLabel={title}
          onValueChange={(v) => {
            tap();
            onChange(v);
          }}
          trackColor={light ? { false: '#C4C7CE', true: color.accent } : { false: color.inkDisabled, true: color.accentDeep }}
          thumbColor={light ? '#FAFAFA' : value ? color.accentBright : color.inkSecondary}
          ios_backgroundColor={light ? '#C4C7CE' : color.inkDisabled}
          testID={`terms-feature-${id}`}
        />
      </View>
      <LearnMore about={title} open={open} onToggle={onToggle} testID={`terms-feature-${id}-more`}>
        <Text style={sheetText()}>{more}</Text>
      </LearnMore>
    </View>
  );
}

/**
 * The required box: "I'm 18 or older and agree to the Terms and Privacy notice". The square is the checkbox (with
 * the whole sentence as its TalkBack name, and the Terms and the Privacy notice as TalkBack actions); a tap on the
 * sentence ticks it too, and the two names in it open them.
 */
export function AgreeBox({ agreed, onChange }: { agreed: boolean; onChange: (v: boolean) => void }) {
  const link = { fontFamily: type.bodySemi, color: color.accent, textDecorationLine: 'underline' } as const;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 48 }}>
      <Pressable
        onPress={() => onChange(!agreed)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: agreed }}
        accessibilityLabel={reaskAgreeLabel()}
        accessibilityActions={[
          { name: 'activate' },
          { name: 'openTerms', label: 'Read the terms' },
          { name: 'openPrivacy', label: 'Read the privacy notice' },
        ]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'openTerms') openUrl(TERMS_URL);
          else if (e.nativeEvent.actionName === 'openPrivacy') openUrl(PRIVACY_URL);
          else onChange(!agreed);
        }}
        style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
        testID="terms-changed-agree-box"
      >
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 6,
            borderWidth: 2,
            borderColor: agreed ? color.accent : color.inkFaint,
            backgroundColor: agreed ? color.accent : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {agreed ? <Text allowFontScaling={false} style={{ color: color.onAccent, fontFamily: type.bodySemi, fontSize: 16, lineHeight: 18 }}>✓</Text> : null}
        </View>
      </Pressable>
      <Text
        onPress={() => onChange(!agreed)}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={{ flex: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink, lineHeight: 22 }}
        testID="terms-changed-agree-words"
      >
        {REASK_WORDS.agreeLead}
        <Text style={link} onPress={() => openUrl(TERMS_URL)} testID="terms-changed-terms-link">
          {REASK_WORDS.agreeTerms}
        </Text>
        {REASK_WORDS.agreeAnd}
        <Text style={link} onPress={() => openUrl(PRIVACY_URL)} testID="terms-changed-privacy-link">
          {REASK_WORDS.agreePrivacy}
        </Text>
      </Text>
    </View>
  );
}
