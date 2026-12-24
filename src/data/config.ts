import { DEFAULT_ACAAN, type AcaanConfig } from "./acaan";
import { STANDARD_CARDS } from "./cards";
import { DEFAULT_STACK } from "./mnemonica";
import type { AcaanMode, DeepPartial, MnemonicaMode, ModuleId, Settings } from "./settings";

export interface ButterflyCard {
  /** Also the image file name: /public/cards/<id>.jpeg */
  id: string;
  label: string;
  special: boolean;
  enabled: boolean;
  /** Uploaded image; null = file in /public/cards. */
  imageUrl: string | null;
  /** Private note for admins, e.g. where the mark is. */
  note: string;
}

export interface GlobalConfig {
  /** Starting settings for users who have not saved their own. */
  defaults: DeepPartial<Settings>;
  modules: Record<ModuleId, boolean>;
  mnemonicaModes: Record<MnemonicaMode, boolean>;
  acaanModes: Record<AcaanMode, boolean>;
  /** New accounts wait for an admin before they can use the app. */
  requireApproval: boolean;
}

/** Everything an admin can edit. Each key is one row of the app_config table. */
export interface AppConfig {
  mnemonica: string[];
  butterfly: ButterflyCard[];
  acaan: AcaanConfig;
  global: GlobalConfig;
}

const card = (id: string, special: boolean, label = id): ButterflyCard => ({
  id, label, special, enabled: true, imageUrl: null, note: "",
});

export const DEFAULT_CONFIG: AppConfig = {
  mnemonica: [...DEFAULT_STACK],
  butterfly: [
    ...STANDARD_CARDS.map((c) => card(c, false)),
    card("Blank", true),
    card("Joker", true),
    card("Joker_2", true, "Joker 2"),
  ],
  acaan: DEFAULT_ACAAN,
  global: {
    defaults: {},
    modules: { butterfly: true, mnemonica: true, acaan: true },
    mnemonicaModes: { flashcard: true, choice: true, typed: true, timed: true, challenge: true },
    acaanModes: { practice: true, speed: true, accuracy: true, challenge: true, review: true },
    requireApproval: true,
  },
};

/** Fills gaps in stored rows from the defaults. */
export function mergeConfig(rows: Partial<AppConfig>): AppConfig {
  const d = DEFAULT_CONFIG;
  const g: Partial<GlobalConfig> = rows.global ?? {};
  return {
    mnemonica: rows.mnemonica ?? d.mnemonica,
    butterfly: rows.butterfly ?? d.butterfly,
    acaan: { ...d.acaan, ...rows.acaan },
    global: {
      ...d.global, ...g,
      modules: { ...d.global.modules, ...g.modules },
      mnemonicaModes: { ...d.global.mnemonicaModes, ...g.mnemonicaModes },
      acaanModes: { ...d.global.acaanModes, ...g.acaanModes },
    },
  };
}
