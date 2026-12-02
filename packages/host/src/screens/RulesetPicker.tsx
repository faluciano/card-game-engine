// ─── Ruleset Picker Screen ─────────────────────────────────────────
// Displays available rulesets and allows the user to select one. A
// thin RN renderer over `useRulesetPickerModel` / `useStoreViewModel`
// from host-core; built-in rulesets are loaded at build time and
// user-imported rulesets are persisted via FileRulesetStore.

import React, { useCallback, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View, findNodeHandle } from "react-native";
import type { HostInstance, ScrollViewInstance } from "react-native";
import { useGameHost } from "@couch-kit/host";
import type { CardGameRuleset, HostAction, HostGameState } from "@card-engine/shared";
import {
  PICKER_TABS,
  formatPlayerRange,
  getStoreActions,
  useRulesetPickerModel,
  useStoreViewModel,
  type PickerTab,
  type RulesetItem,
  type StoreAction,
  type StoreGameModel,
  describeJoinedPlayers,
} from "@card-engine/host-core";
import { ImportModal } from "../components/ImportModal";
import { QRDisplay } from "../components/QRDisplay";
import { TVPressable } from "../components/TVPressable";
import { rulesetStore } from "../storage";
import { styles } from "./RulesetPicker.styles";

// ─── Component ─────────────────────────────────────────────────────

export function RulesetPicker(): React.JSX.Element {
  const { state, dispatch, serverUrl } = useGameHost<HostGameState, HostAction>();
  const model = useRulesetPickerModel(state, dispatch, rulesetStore);

  // Android TV scrolls the focused view into sight: the card's inner
  // Pressable, not the shell that draws the focus ring 21 dp above it, so
  // a card scrolled to the top had its ring and title cut off under the
  // tabs. Scroll to the whole card, with a margin, when its body gains focus.
  const listRef = useRef<ScrollViewInstance>(null);
  const scrollToCard = useCallback((cardY: number) => {
    listRef.current?.scrollTo({ y: Math.max(0, cardY - CARD_FOCUS_MARGIN), animated: true });
  }, []);

  // Up from "Import Ruleset" goes to a card's body rather than (by geometry)
  // to the lowest focusable above it — a card's DELETE button.
  const [lastBodyHandle, setLastBodyHandle] = useState<number | null>(null);
  const lastBodyRef = useCallback((body: HostInstance | null) => {
    setLastBodyHandle(body ? (findNodeHandle(body) ?? null) : null);
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          CHOOSE A GAME
        </Text>
        <View style={styles.qrSection}>
          <QRDisplay url={serverUrl} size={100} />
          <View>
            <Text style={styles.qrHint}>Scan to connect{"\n"}your phone</Text>
            {/* Phones can join from here; say so, or the TV looks empty. */}
            <Text style={styles.joinedPlayers} accessibilityLiveRegion="polite">
              {describeJoinedPlayers(state.players)}
            </Text>
          </View>
        </View>
      </View>

      <TabBar tab={model.tab} onChange={model.setTab} />

      {model.tab === "store" ? (
        <StoreView
          installedSlugs={state.installedSlugs}
          builtInSlugs={model.builtInSlugs}
          dispatch={dispatch}
        />
      ) : model.isLoading ? (
        <Text style={styles.loadingText}>Loading rulesets...</Text>
      ) : (
        <ScrollView ref={listRef} contentContainerStyle={styles.listContent}>
          <View style={styles.grid}>
            {model.rulesetItems.map((item, index) => (
              <RulesetCard
                key={item.key}
                item={item}
                onSelect={model.selectRuleset}
                isFirst={index === 0}
                onBodyFocus={scrollToCard}
                bodyRef={index === model.rulesetItems.length - 1 ? lastBodyRef : undefined}
                onDelete={model.deleteHandlerFor(item)}
                deleteLabel={model.deleteLabelFor(item)}
                isConfirmingDelete={model.confirmingDeleteKey === item.key}
                onCancelDelete={model.cancelDelete}
              />
            ))}
          </View>
          <ImportPlaceholder onPress={model.openModal} nextFocusUp={lastBodyHandle} />
        </ScrollView>
      )}

      <ImportModal
        visible={model.modalVisible}
        onClose={model.closeModal}
        onImport={model.importFromUrl}
        onImportWithSlug={model.importWithSlug}
        allSlugs={model.allSlugs}
      />
    </View>
  );
}

// ─── Ruleset Card ──────────────────────────────────────────────────

/**
 * One library entry. The selectable body and the DELETE control are
 * sibling focusables inside a plain View shell: nesting a Pressable in a
 * Pressable makes D-pad focus order ambiguous and TalkBack announce the
 * delete label as part of the card. The shell carries the focus ring so
 * the whole card still lights up when its body is focused.
 */
/** Space kept above a focused card when the list scrolls to it, in dp. */
const CARD_FOCUS_MARGIN = 12;

const RulesetCard = React.memo(function RulesetCard({
  item,
  onSelect,
  isFirst,
  onBodyFocus,
  bodyRef,
  onDelete,
  deleteLabel,
  isConfirmingDelete,
  onCancelDelete,
}: {
  readonly item: RulesetItem;
  readonly onSelect: (ruleset: CardGameRuleset) => void;
  readonly isFirst: boolean;
  /** Called with the card's y offset in the list when its body gains focus. */
  readonly onBodyFocus: (cardY: number) => void;
  readonly bodyRef?: (body: HostInstance | null) => void;
  readonly onDelete?: () => void;
  readonly deleteLabel: string;
  readonly isConfirmingDelete: boolean;
  readonly onCancelDelete: (item: RulesetItem) => void;
}): React.JSX.Element {
  const [bodyFocused, setBodyFocused] = useState(false);
  const cardYRef = useRef(0);
  const { meta } = item.ruleset;
  const sourceLabel = item.source === "built_in" ? "built-in" : "imported";

  return (
    <View
      style={[styles.card, bodyFocused && styles.cardFocused]}
      onLayout={(e) => {
        cardYRef.current = e.nativeEvent.layout.y;
      }}
    >
      <Pressable
        ref={bodyRef}
        style={styles.cardBody}
        onFocus={() => {
          setBodyFocused(true);
          onBodyFocus(cardYRef.current);
        }}
        onBlur={() => setBodyFocused(false)}
        onPress={() => onSelect(item.ruleset)}
        hasTVPreferredFocus={isFirst}
        accessibilityRole="button"
        accessibilityLabel={`Play ${meta.name}, ${sourceLabel}, ${formatPlayerRange(meta.players)}`}
      >
        <Text style={styles.cardName} numberOfLines={1} ellipsizeMode="tail">
          {meta.name}
        </Text>
        <Text style={styles.cardMeta} numberOfLines={1} ellipsizeMode="tail">
          by {meta.author}
        </Text>
        <Text style={styles.cardMeta}>{formatPlayerRange(meta.players)}</Text>
        <Text style={styles.cardVersion}>v{meta.version}</Text>
        {item.source === "built_in" && <Text style={styles.badge}>BUILT-IN</Text>}
      </Pressable>
      {onDelete != null && (
        <TVPressable
          style={[styles.deleteButton, isConfirmingDelete && styles.deleteButtonConfirming]}
          focusedStyle={styles.deleteButtonFocused}
          onPress={onDelete}
          onBlur={() => onCancelDelete(item)}
          accessibilityLabel={
            isConfirmingDelete ? `Press again to delete ${meta.name}` : `Delete ${meta.name}`
          }
        >
          <Text style={[styles.deleteLabel, isConfirmingDelete && styles.deleteLabelConfirming]}>
            {deleteLabel}
          </Text>
        </TVPressable>
      )}
    </View>
  );
});

// ─── Import Placeholder ────────────────────────────────────────────

function ImportPlaceholder({
  onPress,
  nextFocusUp,
}: {
  readonly onPress: () => void;
  /** Native handle of the card body that Up should move to. */
  readonly nextFocusUp: number | null;
}): React.JSX.Element {
  return (
    <TVPressable
      nextFocusUp={nextFocusUp ?? undefined}
      style={styles.importButton}
      focusedStyle={styles.importButtonFocused}
      onPress={onPress}
      accessibilityLabel="Import a ruleset from a URL"
    >
      <Text style={styles.importIcon}>+</Text>
      <Text style={styles.importLabel}>Import Ruleset</Text>
    </TVPressable>
  );
}

// ─── Tab Bar ───────────────────────────────────────────────────────

function TabBar({
  tab,
  onChange,
}: {
  readonly tab: PickerTab;
  readonly onChange: (tab: PickerTab) => void;
}): React.JSX.Element {
  return (
    <View style={styles.tabBar} accessibilityRole="tablist">
      {PICKER_TABS.map((t) => {
        const active = tab === t.key;
        return (
          <TVPressable
            key={t.key}
            style={[styles.tab, active && styles.tabActive]}
            focusedStyle={styles.tabFocused}
            onPress={() => onChange(t.key)}
            accessibilityRole="tab"
            accessibilityLabel={`${t.label} tab`}
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{t.label}</Text>
          </TVPressable>
        );
      })}
    </View>
  );
}

// ─── Store View (catalog browse + install) ─────────────────────────

function StoreView({
  installedSlugs,
  builtInSlugs,
  dispatch,
}: {
  readonly installedSlugs: HostGameState["installedSlugs"];
  readonly builtInSlugs: readonly string[];
  readonly dispatch: (action: HostAction) => void;
}): React.JSX.Element {
  const { catalog, refetch, error, games } = useStoreViewModel(
    installedSlugs,
    builtInSlugs,
    dispatch,
  );

  if (catalog.tag === "loading") {
    return <Text style={styles.loadingText}>Loading store...</Text>;
  }

  if (catalog.tag === "error") {
    return (
      <View style={styles.storeMessage}>
        <Text style={styles.loadingText}>Couldn't load the store</Text>
        <Text style={styles.storeError}>{catalog.message}</Text>
        <RetryButton onPress={refetch} />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.listContent}>
      {error != null && <Text style={styles.storeError}>{error}</Text>}
      {games.length === 0 ? (
        <Text style={styles.loadingText}>No games available yet</Text>
      ) : (
        <View style={styles.grid}>
          {games.map((entry) => (
            <StoreCard key={entry.game.slug} entry={entry} />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

// ─── Store Card ────────────────────────────────────────────────────

const StoreCard = React.memo(function StoreCard({
  entry,
}: {
  readonly entry: StoreGameModel;
}): React.JSX.Element {
  const { game } = entry;
  const actions = getStoreActions(entry);

  return (
    <View style={styles.card}>
      <Text style={styles.cardName} numberOfLines={1} ellipsizeMode="tail">
        {game.name}
      </Text>
      <Text style={styles.cardMeta} numberOfLines={1} ellipsizeMode="tail">
        by {game.author}
      </Text>
      <Text style={styles.cardMeta}>{formatPlayerRange(game.players)}</Text>
      {game.description != null && game.description !== "" && (
        <Text style={styles.cardDesc} numberOfLines={2} ellipsizeMode="tail">
          {game.description}
        </Text>
      )}
      <Text style={styles.cardVersion}>v{game.version}</Text>
      <View style={styles.actionsRow}>
        {/* Keyed by slot, not label: GET → … → REMOVE must stay the same
            button so the D-pad focus that pressed it stays on this card. */}
        {actions.map((action, slot) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the slot is the button's identity; its label changes as the install progresses
          <ActionButton key={slot} action={action} gameName={game.name} />
        ))}
      </View>
    </View>
  );
});

// ─── Store Action Button ───────────────────────────────────────────

function ActionButton({
  action,
  gameName,
}: {
  readonly action: StoreAction;
  readonly gameName: string;
}): React.JSX.Element {
  const isDisabled = action.variant === "disabled";
  // A busy button looks disabled but stays focusable (a disabled Pressable
  // drops focus), and pressing it does nothing.
  const isBusy = action.variant === "busy";
  const isDanger = action.variant === "danger";

  return (
    <TVPressable
      style={[
        styles.getButton,
        isDanger && styles.removeButton,
        isBusy && styles.getButtonDisabled,
      ]}
      focusedStyle={isDanger ? styles.removeButtonFocused : styles.getButtonFocused}
      disabledStyle={styles.getButtonDisabled}
      onPress={action.onPress}
      disabled={isDisabled}
      accessibilityLabel={isBusy ? `Installing ${gameName}` : `${action.label} ${gameName}`}
      accessibilityState={{ busy: isBusy }}
    >
      <Text
        style={[
          styles.getLabel,
          isDanger && styles.removeLabel,
          (isDisabled || isBusy) && styles.getLabelDisabled,
        ]}
      >
        {action.label}
      </Text>
    </TVPressable>
  );
}

// ─── Retry Button ──────────────────────────────────────────────────

function RetryButton({ onPress }: { readonly onPress: () => void }): React.JSX.Element {
  return (
    <TVPressable
      style={styles.getButton}
      focusedStyle={styles.getButtonFocused}
      onPress={onPress}
      hasTVPreferredFocus
      accessibilityLabel="Retry loading the store"
    >
      <Text style={styles.getLabel}>RETRY</Text>
    </TVPressable>
  );
}
