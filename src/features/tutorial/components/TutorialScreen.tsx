import { router } from "expo-router";
import { X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button, Muted } from "@/shared/components/controls";
import { font, spacing, useAppTheme } from "@/shared/theme/theme";

import { BASICS, type TutorialPage, type TutorialTopic } from "../content";
import { useSampleText } from "../hooks/useSampleText";
import { useCompleteTutorial, useMarkTopicDone } from "../hooks/useTutorial";
import { TopicList } from "./TopicList";
import { TutorialExampleCard } from "./TutorialExampleCard";

/**
 * Full-screen tutorial: the basics (no `topic`), which end with what to do next, or
 * one topic. Swipe or use Back/Next. Leaving the basics in any way completes the
 * first-run tutorial; reaching a topic's last page ticks it.
 */
export function TutorialScreen({ topic, hasAccounts }: { topic?: TutorialTopic; hasAccounts: boolean }) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pager = useRef<ScrollViewInstance>(null);
  const [index, setIndex] = useState(0);
  const { mutate: complete } = useCompleteTutorial();
  const { mutate: markDone } = useMarkTopicDone();

  const pages = topic?.pages ?? BASICS;
  const count = topic ? pages.length : pages.length + 1; // Basics end with "You're ready".
  const last = index === count - 1;
  const topicId = topic?.id;

  useEffect(() => {
    if (topicId) return;
    return () => void complete();
  }, [topicId, complete]);

  useEffect(() => {
    if (topicId && last) void markDone(topicId);
  }, [topicId, last, markDone]);

  const go = (next: number) => {
    setIndex(next);
    pager.current?.scrollTo({ x: next * width, animated: true });
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={[styles.header, { borderColor: colors.border }]}>
        <View style={styles.flex}>
          <Text numberOfLines={1} style={[styles.headerTitle, { color: colors.text }]}>
            {topic?.title ?? "How RE-Money works"}
          </Text>
          <Muted>
            Page {index + 1} of {count}
          </Muted>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={topic || last ? "Close" : "Skip the tutorial"}
          onPress={() => router.back()}
          hitSlop={8}
          style={styles.close}
        >
          {topic || last ? (
            <X size={22} color={colors.text} />
          ) : (
            <Text style={[styles.skip, { color: colors.primary }]}>Skip</Text>
          )}
        </Pressable>
      </View>

      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) => {
          const page = Math.round(event.nativeEvent.contentOffset.x / width);
          setIndex(Math.min(Math.max(page, 0), count - 1));
        }}
        style={styles.flex}
      >
        {Array.from({ length: count }, (_, position) => (
          <View
            key={position}
            style={{ width }}
            // Screen readers read only the page on screen.
            importantForAccessibility={position === index ? "auto" : "no-hide-descendants"}
            accessibilityElementsHidden={position !== index}
          >
            <ScrollView contentContainerStyle={styles.page}>
              {position < pages.length ? <PageContent page={pages[position]} /> : <ReadyPage hasAccounts={hasAccounts} />}
            </ScrollView>
          </View>
        ))}
      </ScrollView>

      <View style={[styles.footer, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        {index > 0 ? <Button label="Back" variant="secondary" onPress={() => go(index - 1)} style={styles.flex} /> : null}
        <Button label={last ? "Done" : "Next"} onPress={() => (last ? router.back() : go(index + 1))} style={styles.flex} />
      </View>
    </View>
  );
}

function PageContent({ page }: { page: TutorialPage }) {
  const { colors } = useAppTheme();
  const sampleText = useSampleText();
  const { Icon } = page;
  return (
    <>
      <PageHeading title={page.title} icon={<Icon size={34} color={colors.onPrimary} />} text={sampleText(page.text)} />
      {page.example ? <TutorialExampleCard example={page.example} /> : null}
      {page.places?.map(({ Icon: PlaceIcon, name, text }) => (
        <View key={name} style={styles.place}>
          <PlaceIcon size={24} color={colors.primary} />
          <View style={styles.flex}>
            <Text style={[styles.placeName, { color: colors.text }]}>{name}</Text>
            <Muted>{text}</Muted>
          </View>
        </View>
      ))}
      {page.points?.map((point) => (
        <View key={point} style={styles.point}>
          <Text style={[styles.text, { color: colors.primary }]}>•</Text>
          <Text style={[styles.text, styles.flex, { color: colors.text }]}>{sampleText(point)}</Text>
        </View>
      ))}
    </>
  );
}

function PageHeading({ title, icon, text }: { title: string; icon: React.ReactNode; text: string }) {
  const { colors } = useAppTheme();
  return (
    <>
      <View style={[styles.badge, { backgroundColor: colors.primary }]}>{icon}</View>
      <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[styles.text, styles.center, { color: colors.text }]}>{text}</Text>
    </>
  );
}

/** Last page of the basics: the first real step, then the topics to read now or later. */
function ReadyPage({ hasAccounts }: { hasAccounts: boolean }) {
  const { colors } = useAppTheme();
  const restoreBackup = () => {
    router.dismissAll();
    router.navigate("/settings");
  };
  return (
    <>
      <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
        You&apos;re ready
      </Text>
      {hasAccounts ? null : (
        <View style={styles.actions}>
          <Text style={[styles.text, styles.center, { color: colors.text }]}>
            Start by adding the first place you keep money.
          </Text>
          <Button label="Add your first account" onPress={() => router.replace("/account")} />
          <Button label="Restore a backup" variant="secondary" onPress={restoreBackup} />
          <Muted style={styles.center}>Used RE-Money before? Open Backup and restore in Settings to load your file.</Muted>
        </View>
      )}
      <Text style={[styles.text, styles.center, { color: colors.text }]}>
        Want to know more? Open a topic now, or find them later in Settings → Tutorial.
      </Text>
      <TopicList />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    minHeight: 56,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: { fontSize: font.body, fontWeight: "700" },
  close: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  skip: { fontSize: font.title, fontWeight: "700" },
  page: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md, alignItems: "center" },
  badge: { width: 68, height: 68, borderRadius: 34, alignItems: "center", justifyContent: "center", marginTop: spacing.sm },
  title: { fontSize: font.large, fontWeight: "800", textAlign: "center" },
  text: { fontSize: font.body, lineHeight: 22 },
  center: { textAlign: "center" },
  place: { flexDirection: "row", alignItems: "center", gap: spacing.md, alignSelf: "stretch", minHeight: 44 },
  placeName: { fontSize: font.body, fontWeight: "700" },
  point: { flexDirection: "row", gap: spacing.sm, alignSelf: "stretch" },
  actions: { alignSelf: "stretch", gap: spacing.sm },
  footer: { flexDirection: "row", gap: spacing.sm, padding: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
});
