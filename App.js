import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  Pressable,
  Modal,
  ScrollView,
  StyleSheet,
  Dimensions,
  Platform,
  StatusBar,
  Alert,
  Linking,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  generatePuzzleFor,
  peersOf,
  cluesFor,
  levelsUntilNextTier,
  LEVELS_PER_STEP,
  TIER_LEVELS,
} from "./sudoku";
import { ADS_AVAILABLE, initAds, showRewardedAd } from "./ads";
import { PRIVACY_SECTIONS, PRIVACY_URL, PRIVACY_UPDATED } from "./privacy";

// ---- Configurações ----
const AD_SECONDS = 5; // anúncio simulado (só no Expo Go). Anúncio real: duração definida pelo Google.
const MAX_MISTAKES = 3;
const MISTAKES_AFTER_AD = 0;
const STORAGE_KEY = "minisudoku:v3";
const APP_VERSION = "1.0.0";

const DIFFS = {
  easy: { label: "Fácil", next: "Médio", color: "#10b981", icon: "leaf" },
  medium: { label: "Médio", next: "Difícil", color: "#f59e0b", icon: "flash" },
  hard: { label: "Difícil", next: null, color: "#ef4444", icon: "skull" },
};

const EMPTY_STATS = {
  easy: { played: 0, best: null },
  medium: { played: 0, best: null },
  hard: { played: 0, best: null },
};

const BOARD = Math.min(Dimensions.get("window").width - 24, 400);
const CELL = Math.floor(BOARD / 6);
const THICK = "#475569";
const THIN = "#e2e8f0";

function createGame(tier, level) {
  const { puzzle, solution } = generatePuzzleFor(tier, level);
  return {
    level,
    diff: tier,
    puzzle,
    solution,
    values: [...puzzle],
    notes: Array.from({ length: 36 }, () => []),
    given: puzzle.map((v) => v !== 0),
  };
}

const fmt = (s) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
const fmtBest = (s) => (s === null || s === undefined ? "--:--" : fmt(s));

export default function App() {
  const [screen, setScreen] = useState("home"); // 'home' | 'game'
  const [progress, setProgress] = useState({ easy: 1, medium: 1, hard: 1 }); // próximo nível de cada dificuldade
  const [currentTier, setCurrentTier] = useState("easy");
  const [game, setGame] = useState(() => createGame("easy", 1));
  const [stats, setStats] = useState(EMPTY_STATS);
  const [loaded, setLoaded] = useState(false);
  const [history, setHistory] = useState([]);
  const [selected, setSelected] = useState(null);
  const [notesMode, setNotesMode] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [ad, setAd] = useState(null); // anúncio simulado: { left, kind }
  const [adBusy, setAdBusy] = useState(false); // anúncio real em andamento
  const [result, setResult] = useState(null); // { seconds, isRecord, best }

  const peerSet = useMemo(
    () => (selected === null ? new Set() : peersOf(selected)),
    [selected],
  );
  const selValue = selected === null ? 0 : game.values[selected];

  // Carregar dados salvos e iniciar o AdMob
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw);
          if (saved.progress) {
            const tier = saved.currentTier || "easy";
            setProgress({ easy: 1, medium: 1, hard: 1, ...saved.progress });
            setCurrentTier(tier);
            setGame(createGame(tier, saved.progress[tier] || 1));
          }
          if (saved.stats) setStats({ ...EMPTY_STATS, ...saved.stats });
        }
      } catch (e) {}
      setLoaded(true);
      initAds();
    })();
  }, []);

  // Salvar sempre que mudar
  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ progress, currentTier, stats }),
    ).catch(() => {});
  }, [progress, currentTier, stats, loaded]);

  // Cronômetro
  const paused =
    screen !== "game" ||
    !!result ||
    gameOver ||
    menuOpen ||
    statsOpen ||
    privacyOpen ||
    !!ad ||
    adBusy;
  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [paused]);

  // Contagem do anúncio simulado
  useEffect(() => {
    if (!ad || ad.left <= 0) return;
    const t = setTimeout(
      () => setAd((a) => a && { ...a, left: a.left - 1 }),
      1000,
    );
    return () => clearTimeout(t);
  }, [ad]);

  const resetRound = () => {
    setHistory([]);
    setSelected(null);
    setNotesMode(false);
    setSeconds(0);
    setMistakes(0);
    setGameOver(false);
    setResult(null);
    setMenuOpen(false);
  };

  const startLevel = (tier) => {
    setCurrentTier(tier);
    setGame(createGame(tier, progress[tier]));
    resetRound();
    setScreen("game");
  };

  const restartLevel = () => {
    setGame((g) => ({
      ...g,
      values: [...g.puzzle],
      notes: Array.from({ length: 36 }, () => []),
    }));
    resetRound();
  };

  const goHome = () => {
    setMenuOpen(false);
    setScreen("home");
  };

  const finish = () => {
    const diff = game.diff;
    const prev = stats[diff].best;
    const isRecord = prev === null || seconds < prev;
    const best = isRecord ? seconds : prev;
    setStats((s) => ({ ...s, [diff]: { played: s[diff].played + 1, best } }));
    setProgress((p) => ({ ...p, [diff]: Math.max(p[diff], game.level + 1) }));
    let advancedTo = null;
    if (diff !== "hard" && game.level === TIER_LEVELS) {
      advancedTo = diff === "easy" ? "medium" : "hard";
      setCurrentTier(advancedTo);
    }
    setResult({ seconds, isRecord, best, advancedTo });
  };

  // Aplica uma mudança guardando o estado anterior para o "Desfazer"
  const commit = (values, notes) => {
    setHistory((h) => [...h, { values: game.values, notes: game.notes }]);
    setGame((g) => ({ ...g, values, notes }));
    if (values.every((v, i) => v === game.solution[i])) finish();
  };

  const canEdit =
    selected !== null && !game.given[selected] && !result && !gameOver;

  const place = (n) => {
    if (!canEdit) return;
    if (notesMode) {
      if (game.values[selected] !== 0) return;
      const notes = [...game.notes];
      const cur = notes[selected];
      notes[selected] = cur.includes(n)
        ? cur.filter((x) => x !== n)
        : [...cur, n].sort();
      commit(game.values, notes);
      return;
    }
    if (game.values[selected] === n) return;
    const values = [...game.values];
    values[selected] = n;
    const notes = game.notes.map((a, i) =>
      i === selected ? [] : peerSet.has(i) ? a.filter((x) => x !== n) : a,
    );
    commit(values, notes);
    if (n !== game.solution[selected]) {
      const m = mistakes + 1;
      setMistakes(m);
      if (m >= MAX_MISTAKES) setGameOver(true);
    }
  };

  const erase = () => {
    if (!canEdit) return;
    if (game.values[selected] === 0 && game.notes[selected].length === 0)
      return;
    const values = [...game.values];
    values[selected] = 0;
    const notes = [...game.notes];
    notes[selected] = [];
    commit(values, notes);
  };

  const undo = () => {
    if (history.length === 0 || result || gameOver) return;
    const last = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setGame((g) => ({ ...g, values: last.values, notes: last.notes }));
  };

  const applyHint = () => {
    const values = [...game.values];
    values[selected] = game.solution[selected];
    const notes = [...game.notes];
    notes[selected] = [];
    commit(values, notes);
    setAd(null);
  };

  const continueAfterAd = () => {
    setMistakes(MISTAKES_AFTER_AD);
    setGameOver(false);
    setAd(null);
  };

  // Pede um anúncio: real (AdMob) se disponível, senão o simulado
  const requestAd = async (kind) => {
    if (!ADS_AVAILABLE) {
      setAd({ left: AD_SECONDS, kind });
      return;
    }
    setAdBusy(true);
    const status = await showRewardedAd();
    setAdBusy(false);
    if (status === "earned") {
      if (kind === "hint") applyHint();
      else continueAfterAd();
    } else if (status === "error") {
      Alert.alert(
        "Anúncio indisponível",
        "Não foi possível carregar o anúncio agora. Tente de novo em instantes.",
      );
    }
  };

  const askHint = () => {
    if (!canEdit || game.values[selected] === game.solution[selected]) {
      Alert.alert(
        "Dica",
        "Toque em uma célula vazia (ou errada) e depois em Dica.",
      );
      return;
    }
    requestAd("hint");
  };

  const openPrivacy = () => {
    setMenuOpen(false);
    setPrivacyOpen(true);
  };

  const renderCell = (i) => {
    const r = Math.floor(i / 6);
    const c = i % 6;
    const v = game.values[i];
    const isSel = i === selected;
    const same = selValue !== 0 && v === selValue;
    const wrong = !game.given[i] && v !== 0 && v !== game.solution[i];
    const bg = isSel
      ? "#c7d2fe"
      : same
        ? "#ddd6fe"
        : peerSet.has(i)
          ? "#eef2ff"
          : "#ffffff";
    const color = wrong ? "#dc2626" : game.given[i] ? "#475569" : "#4f46e5";
    return (
      <Pressable
        key={i}
        onPress={() => setSelected(i)}
        style={[
          styles.cell,
          {
            backgroundColor: bg,
            borderRightWidth: c < 5 ? (c % 3 === 2 ? 3 : 1) : 0,
            borderRightColor: c % 3 === 2 ? THICK : THIN,
            borderBottomWidth: r < 5 ? (r % 2 === 1 ? 3 : 1) : 0,
            borderBottomColor: r % 2 === 1 ? THICK : THIN,
          },
        ]}
      >
        {v !== 0 ? (
          <Text
            style={[
              styles.cellText,
              { color, fontWeight: game.given[i] ? "700" : "400" },
            ]}
          >
            {v}
          </Text>
        ) : (
          <View style={styles.notesWrap}>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <Text key={n} style={styles.note}>
                {game.notes[i].includes(n) ? n : ""}
              </Text>
            ))}
          </View>
        )}
      </Pressable>
    );
  };

  const d = DIFFS[game.diff];
  const totalPlayed =
    stats.easy.played + stats.medium.played + stats.hard.played;
  const adIsContinue = ad && ad.kind === "continue";

  const tierSub = (key) => {
    const n = progress[key];
    const clues = cluesFor(key, n);
    const left = levelsUntilNextTier(key, n);
    return left
      ? `${clues} números iniciais, faltam ${left} para o ${DIFFS[key].next}`
      : `${clues} números iniciais`;
  };

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="dark-content" />

      {screen === "home" ? (
        /* ------------------------- HOME ------------------------- */
        <View style={styles.home}>
          <Ionicons
            name="grid"
            size={56}
            color="#4f46e5"
            style={{ alignSelf: "center" }}
          />
          <Text style={styles.logo}>Mini Sudoku</Text>
          <Text style={styles.logoSub}>Grade 6x6, números de 1 a 6</Text>

          <Pressable
            style={[styles.primaryBtn, styles.continueBtn]}
            onPress={() =>
              result ? startLevel(currentTier) : setScreen("game")
            }
          >
            <Ionicons name="play" size={20} color="#fff" />
            <Text style={styles.primaryText}>
              {result
                ? `Jogar: ${DIFFS[currentTier].label}, nível ${progress[currentTier]}`
                : `Continuar: ${d.label}, nível ${game.level}`}
            </Text>
          </Pressable>

          <Text style={styles.sectionLabel}>Escolher dificuldade</Text>
          {Object.entries(DIFFS).map(([key, info]) => (
            <Pressable
              key={key}
              style={[
                styles.diffCard,
                currentTier === key && { borderColor: info.color },
              ]}
              onPress={() => startLevel(key)}
            >
              <Ionicons name={info.icon} size={24} color={info.color} />
              <View style={{ flex: 1 }}>
                <Text style={styles.diffLabel}>{info.label}</Text>
                <Text style={styles.diffSub}>{tierSub(key)}</Text>
              </View>
              <Text style={[styles.diffLevel, { color: info.color }]}>
                Nível {progress[key]}
              </Text>
            </Pressable>
          ))}

          <Pressable style={styles.linkBtn} onPress={() => setStatsOpen(true)}>
            <Ionicons name="stats-chart" size={18} color="#475569" />
            <Text style={styles.linkText}>Estatísticas</Text>
          </Pressable>
          <Pressable
            style={styles.linkBtn}
            onPress={() => setPrivacyOpen(true)}
          >
            <Ionicons name="shield-checkmark" size={18} color="#475569" />
            <Text style={styles.linkText}>Política de privacidade</Text>
          </Pressable>
        </View>
      ) : (
        /* ------------------------- JOGO ------------------------- */
        <>
          <View style={styles.header}>
            <View style={[styles.badge, { borderColor: d.color }]}>
              <Text style={[styles.badgeText, { color: d.color }]}>
                {d.label}
              </Text>
            </View>
            <Text style={styles.title}>Nível {game.level}</Text>
            <Text style={styles.timer}>{fmt(seconds)}</Text>
            <Pressable onPress={() => setMenuOpen(true)} hitSlop={12}>
              <Ionicons name="menu" size={28} color="#475569" />
            </Pressable>
          </View>

          <View style={styles.infoRow}>
            <Ionicons
              name="close-circle"
              size={18}
              color={mistakes > 0 ? "#dc2626" : "#94a3b8"}
            />
            <Text
              style={[styles.infoText, mistakes > 0 && { color: "#dc2626" }]}
            >
              Erros: {mistakes}/{MAX_MISTAKES}
            </Text>
          </View>

          <View style={styles.boardArea}>
            <View style={styles.board}>
              {[0, 1, 2, 3, 4, 5].map((r) => (
                <View key={r} style={{ flexDirection: "row" }}>
                  {[0, 1, 2, 3, 4, 5].map((c) => renderCell(r * 6 + c))}
                </View>
              ))}
            </View>
          </View>

          <View style={styles.actions}>
            <ActionBtn
              icon="arrow-undo"
              label="Desfazer"
              onPress={undo}
              disabled={history.length === 0}
            />
            <ActionBtn
              icon="pencil"
              label="Anotar"
              onPress={() => setNotesMode((m) => !m)}
              active={notesMode}
            />
            <ActionBtn
              icon="close"
              label="Apagar"
              onPress={erase}
              disabled={!canEdit}
            />
            <ActionBtn icon="bulb-outline" label="Dica" onPress={askHint} />
          </View>

          <View style={styles.pad}>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <Pressable key={n} style={styles.padBtn} onPress={() => place(n)}>
                <Text style={styles.padText}>{n}</Text>
              </Pressable>
            ))}
          </View>
        </>
      )}

      {/* ---------------------- MENU ---------------------- */}
      <Modal
        visible={menuOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setMenuOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setMenuOpen(false)} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.sectionLabel}>Dificuldade</Text>
          <View style={styles.chipRow}>
            {Object.entries(DIFFS).map(([key, info]) => (
              <Pressable
                key={key}
                style={[
                  styles.chip,
                  game.diff === key && {
                    borderColor: info.color,
                    backgroundColor: info.color + "18",
                  },
                ]}
                onPress={() => {
                  setMenuOpen(false);
                  if (game.diff !== key || result) startLevel(key);
                }}
              >
                <Ionicons name={info.icon} size={22} color={info.color} />
                <Text style={styles.chipLabel}>{info.label}</Text>
                <Text style={[styles.chipLevel, { color: info.color }]}>
                  Nível {progress[key]}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.grid}>
            <Tile icon="home" text="Início" onPress={goHome} />
            <Tile
              icon="reload-circle"
              text="Reiniciar nível"
              onPress={restartLevel}
            />
            <Tile
              icon="stats-chart"
              text="Estatísticas"
              onPress={() => {
                setMenuOpen(false);
                setStatsOpen(true);
              }}
            />
            <Tile
              icon="school"
              text="Como jogar"
              onPress={() =>
                Alert.alert(
                  "Como jogar",
                  `Preencha a grade 6x6 com números de 1 a 6, sem repetir na linha, na coluna e no bloco 2x3.\n\nVocê pode errar até ${
                    MAX_MISTAKES - 1
                  } vezes. No ${MAX_MISTAKES}º erro o jogo termina, mas você pode continuar vendo um anúncio.\n\nA cada ${LEVELS_PER_STEP} níveis o puzzle começa com 1 número a menos. Ao concluir ${TIER_LEVELS} níveis do Fácil ou do Médio, você avança automaticamente para a próxima dificuldade.`,
                )
              }
            />
            <Tile
              icon="shield-checkmark"
              text="Privacidade"
              onPress={openPrivacy}
            />
            <Tile
              icon="information-circle"
              text="Sobre"
              onPress={() =>
                Alert.alert("Mini Sudoku", `Versão ${APP_VERSION}`)
              }
            />
          </View>
        </View>
      </Modal>

      {/* ---------------------- ESTATÍSTICAS ---------------------- */}
      <Modal
        visible={statsOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setStatsOpen(false)}
      >
        <View style={styles.dialogBackdrop}>
          <View style={styles.dialog}>
            <CloseBtn onPress={() => setStatsOpen(false)} />
            <Text style={styles.dialogTitle}>Estatísticas</Text>
            <Text style={styles.dialogText}>
              Partidas concluídas: {totalPlayed}
            </Text>
            <View style={styles.statsHead}>
              <Text style={[styles.statsCol, { flex: 1.4, textAlign: "left" }]}>
                Dificuldade
              </Text>
              <Text style={styles.statsCol}>Partidas</Text>
              <Text style={styles.statsCol}>Melhor tempo</Text>
            </View>
            {Object.entries(DIFFS).map(([key, info]) => (
              <View key={key} style={styles.statsRow}>
                <View
                  style={[
                    styles.statsCell,
                    { flex: 1.4, flexDirection: "row", gap: 8 },
                  ]}
                >
                  <Ionicons name={info.icon} size={18} color={info.color} />
                  <Text style={styles.statsLabel}>{info.label}</Text>
                </View>
                <Text style={styles.statsValue}>{stats[key].played}</Text>
                <Text style={styles.statsValue}>
                  {fmtBest(stats[key].best)}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </Modal>

      {/* ---------------------- POLÍTICA DE PRIVACIDADE ---------------------- */}
      <Modal
        visible={privacyOpen}
        animationType="slide"
        onRequestClose={() => setPrivacyOpen(false)}
      >
        <View style={[styles.screen, { backgroundColor: "#fff" }]}>
          <View style={styles.header}>
            <Text style={styles.title}>Política de privacidade</Text>
            <Pressable onPress={() => setPrivacyOpen(false)} hitSlop={12}>
              <Ionicons name="close" size={28} color="#475569" />
            </Pressable>
          </View>
          <ScrollView
            contentContainerStyle={{ padding: 20, paddingBottom: 48 }}
          >
            <Text style={styles.privUpdated}>
              Última atualização: {PRIVACY_UPDATED}
            </Text>
            {PRIVACY_SECTIONS.map((s) => (
              <View key={s.title}>
                <Text style={styles.privTitle}>{s.title}</Text>
                <Text style={styles.privBody}>{s.body}</Text>
              </View>
            ))}
            {!!PRIVACY_URL && (
              <Pressable
                style={[
                  styles.primaryBtn,
                  { marginTop: 24, alignSelf: "center" },
                ]}
                onPress={() => Linking.openURL(PRIVACY_URL)}
              >
                <Text style={styles.primaryText}>Abrir versão online</Text>
              </Pressable>
            )}
          </ScrollView>
        </View>
      </Modal>

      {/* ---------------------- ANÚNCIO SIMULADO (Expo Go) ---------------------- */}
      <Modal visible={!!ad} transparent animationType="fade">
        <View style={styles.dialogBackdrop}>
          <View style={styles.dialog}>
            <Text style={styles.dialogTitle}>Anúncio (simulado)</Text>
            <Text style={styles.dialogText}>
              {ad && ad.left > 0
                ? `Aguarde ${ad.left}s para ${adIsContinue ? "continuar jogando" : "receber a dica"}...`
                : adIsContinue
                  ? "Pronto! Você pode continuar jogando."
                  : "Pronto! Sua dica está liberada."}
            </Text>
            <Pressable
              style={[styles.primaryBtn, ad && ad.left > 0 && { opacity: 0.4 }]}
              disabled={!ad || ad.left > 0}
              onPress={adIsContinue ? continueAfterAd : applyHint}
            >
              <Text style={styles.primaryText}>
                {adIsContinue ? "Continuar jogando" : "Receber dica"}
              </Text>
            </Pressable>
            <Pressable onPress={() => setAd(null)}>
              <Text style={styles.cancel}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* ---------------------- FIM DE JOGO (3 erros) ---------------------- */}
      <Modal
        visible={gameOver && !ad && !adBusy && screen === "game"}
        transparent
        animationType="fade"
      >
        <View style={styles.dialogBackdrop}>
          <View style={styles.dialog}>
            <CloseBtn onPress={goHome} />
            <Ionicons name="heart-dislike" size={44} color="#dc2626" />
            <Text style={styles.dialogTitle}>Fim de jogo</Text>
            <Text style={styles.dialogText}>
              Você cometeu {MAX_MISTAKES} erros.
            </Text>
            <Pressable
              style={styles.primaryBtn}
              onPress={() => requestAd("continue")}
            >
              <Text style={styles.primaryText}>Ver anúncio e continuar</Text>
            </Pressable>
            <Pressable onPress={restartLevel}>
              <Text style={styles.cancel}>Recomeçar este nível</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* ---------------------- NÍVEL CONCLUÍDO ---------------------- */}
      <Modal
        visible={!!result && screen === "game"}
        transparent
        animationType="fade"
      >
        <View style={styles.dialogBackdrop}>
          <View style={styles.dialog}>
            <CloseBtn onPress={goHome} />
            <Text style={styles.dialogTitle}>Nível concluído!</Text>
            {result && (
              <>
                <Text style={styles.bigTime}>{fmt(result.seconds)}</Text>
                {result.isRecord ? (
                  <Text style={styles.record}>Novo melhor tempo!</Text>
                ) : (
                  <Text style={styles.dialogText}>
                    Seu melhor tempo: {fmt(result.best)}
                  </Text>
                )}
                {/* O ranking com percentual de jogadores entra aqui quando houver servidor. */}
                {result.advancedTo && (
                  <Text style={styles.record}>
                    Você avançou para o {DIFFS[result.advancedTo].label}!
                  </Text>
                )}
                <Text style={styles.soon}>Ranking global em breve</Text>
              </>
            )}
            <Pressable
              style={styles.primaryBtn}
              onPress={() => startLevel(currentTier)}
            >
              <Text style={styles.primaryText}>
                {result && result.advancedTo
                  ? `Ir para o ${DIFFS[result.advancedTo].label}`
                  : "Próximo nível"}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function ActionBtn({ icon, label, onPress, disabled, active }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={styles.actionWrap}>
      <View
        style={[
          styles.actionBtn,
          active && { backgroundColor: "#e0e7ff" },
          disabled && { opacity: 0.4 },
        ]}
      >
        <Ionicons
          name={icon}
          size={22}
          color={active ? "#4f46e5" : "#475569"}
        />
      </View>
      <Text style={styles.actionLabel}>{label}</Text>
    </Pressable>
  );
}

function Tile({ icon, text, onPress }) {
  return (
    <Pressable style={styles.tile} onPress={onPress}>
      <Ionicons name={icon} size={26} color="#4f46e5" />
      <Text style={styles.tileText}>{text}</Text>
    </Pressable>
  );
}

function CloseBtn({ onPress }) {
  return (
    <Pressable style={styles.closeBtn} onPress={onPress} hitSlop={12}>
      <Ionicons name="close" size={24} color="#64748b" />
    </Pressable>
  );
}

const shadow = {
  elevation: 2,
  shadowColor: "#000",
  shadowOpacity: 0.1,
  shadowRadius: 4,
  shadowOffset: { width: 0, height: 2 },
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#f8fafc",
    paddingTop: Platform.OS === "android" ? StatusBar.currentHeight : 44,
  },

  // Home
  home: { flex: 1, padding: 24, justifyContent: "center" },
  logo: {
    fontSize: 34,
    fontWeight: "800",
    color: "#1e293b",
    textAlign: "center",
    marginTop: 8,
  },
  logoSub: {
    fontSize: 14,
    color: "#64748b",
    textAlign: "center",
    marginBottom: 24,
  },
  continueBtn: {
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    marginTop: 4,
    marginBottom: 12,
  },
  linkBtn: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    padding: 10,
  },
  linkText: { fontSize: 16, color: "#475569", fontWeight: "600" },

  // Cartão de progresso
  progressCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    ...shadow,
  },
  progressTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
  },
  progressTitle: { flex: 1, fontSize: 18, fontWeight: "700", color: "#1e293b" },
  progressTier: { fontSize: 15, fontWeight: "700" },
  barBg: {
    height: 8,
    borderRadius: 4,
    backgroundColor: "#e2e8f0",
    overflow: "hidden",
    marginBottom: 8,
  },
  barFill: { height: 8, borderRadius: 4 },
  progressText: { fontSize: 13, color: "#64748b" },

  // Jogo
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: THIN,
    backgroundColor: "#fff",
  },
  badge: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: { fontWeight: "700", fontSize: 13 },
  title: { flex: 1, fontSize: 20, fontWeight: "700", color: "#1e293b" },
  timer: { fontSize: 16, color: "#64748b", fontVariant: ["tabular-nums"] },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingTop: 12,
  },
  infoText: { fontSize: 15, fontWeight: "600", color: "#64748b" },
  boardArea: { flex: 1, alignItems: "center", justifyContent: "center" },
  board: { borderWidth: 3, borderColor: THICK, backgroundColor: "#fff" },
  cell: {
    width: CELL,
    height: CELL,
    alignItems: "center",
    justifyContent: "center",
  },
  cellText: { fontSize: CELL * 0.5 },
  notesWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    width: CELL - 6,
    height: CELL - 6,
  },
  note: {
    width: "33.33%",
    height: "50%",
    textAlign: "center",
    textAlignVertical: "center",
    fontSize: CELL * 0.22,
    color: "#64748b",
  },
  actions: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 16,
    marginBottom: 16,
  },
  actionWrap: { alignItems: "center", width: 64 },
  actionBtn: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    ...shadow,
  },
  actionLabel: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
  },
  pad: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    marginBottom: 28,
    paddingHorizontal: 12,
  },
  padBtn: {
    width: 48,
    height: 52,
    borderRadius: 12,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    ...shadow,
  },
  padText: { fontSize: 24, color: "#4f46e5" },

  // Cards de dificuldade e menu
  sectionLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#64748b",
    marginBottom: 10,
    textTransform: "uppercase",
  },
  diffCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    marginBottom: 10,
    borderRadius: 14,
    backgroundColor: "#fff",
    borderWidth: 2,
    borderColor: "#e2e8f0",
  },
  diffLabel: { fontSize: 16, fontWeight: "700", color: "#1e293b" },
  diffSub: { fontSize: 12, color: "#64748b", marginTop: 2 },
  diffLevel: { fontWeight: "700" },
  chipRow: { flexDirection: "row", gap: 10, marginBottom: 20 },
  chip: {
    flex: 1,
    alignItems: "center",
    gap: 4,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: THIN,
    backgroundColor: "#fff",
  },
  chipLabel: { fontSize: 14, fontWeight: "700", color: "#1e293b" },
  chipLevel: { fontSize: 12, fontWeight: "700" },

  // Menu
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)" },
  sheet: {
    backgroundColor: "#f8fafc",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 32,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#cbd5e1",
    marginBottom: 16,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 12,
  },
  tile: {
    width: "31.5%",
    alignItems: "center",
    gap: 8,
    paddingVertical: 16,
    borderRadius: 16,
    backgroundColor: "#eef2ff",
  },
  tileText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#1e293b",
    textAlign: "center",
  },

  // Diálogos
  dialogBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  dialog: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: "#fff",
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
  },
  closeBtn: { position: "absolute", top: 12, right: 12, padding: 4 },
  dialogTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#1e293b",
    marginBottom: 12,
    marginTop: 4,
  },
  dialogText: {
    fontSize: 16,
    color: "#475569",
    textAlign: "center",
    marginBottom: 20,
  },
  bigTime: {
    fontSize: 44,
    fontWeight: "700",
    color: "#4f46e5",
    marginBottom: 8,
  },
  record: {
    fontSize: 16,
    fontWeight: "700",
    color: "#10b981",
    marginBottom: 8,
  },
  soon: { fontSize: 13, color: "#94a3b8", marginBottom: 20 },
  primaryBtn: {
    backgroundColor: "#4f46e5",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 28,
  },
  primaryText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  cancel: { marginTop: 14, color: "#64748b" },

  // Estatísticas
  statsHead: {
    flexDirection: "row",
    width: "100%",
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: THIN,
  },
  statsCol: {
    flex: 1,
    fontSize: 12,
    fontWeight: "700",
    color: "#64748b",
    textAlign: "center",
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    width: "100%",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#f1f5f9",
  },
  statsCell: { alignItems: "center" },
  statsLabel: { fontSize: 15, fontWeight: "600", color: "#1e293b" },
  statsValue: {
    flex: 1,
    fontSize: 15,
    color: "#1e293b",
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },

  // Privacidade
  privUpdated: { fontSize: 13, color: "#64748b", marginBottom: 8 },
  privTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1e293b",
    marginTop: 18,
    marginBottom: 6,
  },
  privBody: { fontSize: 15, lineHeight: 22, color: "#334155" },
});
