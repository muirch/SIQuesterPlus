/**
 * The .siq package object model: plain mutable data (ADR-007).
 *
 * Interfaces mirror the C# reference classes (si/src/Common/SIPackages/*.cs) with
 * behavior moved to module functions. Maps preserve insertion order, which is the
 * serialization order for parameters — never sort them.
 */

/** Common information attached to package/round/theme/question (Info.cs). */
export interface Info {
  authors: string[];
  sources: string[];
  comments: string;
  /** Comments visible to the showman only; absent ≠ empty (Info.cs `ShowmanComments`). */
  showmanComments?: string;
}

/**
 * A single content item of a question (ContentItem.cs).
 *
 * `placement` is stored only when it differs from the type default
 * (`background` for audio, `screen` otherwise) — see effectivePlacement().
 */
export interface ContentItem {
  /** Content type: `text` / `image` / `audio` / `video` / `html`. */
  type: string;
  /** Inline text, or a media file name in the matching collection when `isRef`. */
  value: string;
  isRef: boolean;
  /** Set only when it differs from the type default. */
  placement?: string;
  /** Play duration in whole seconds; 0 = not set. */
  durationSeconds: number;
  /** Should playback wait for this item to finish (default true). */
  waitForFinish: boolean;
}

/** A range of numbers with a step (Core/NumberSet.cs). */
export interface NumberSet {
  minimum: number;
  maximum: number;
  step: number;
}

/**
 * A question/step parameter (StepParameter.cs). Exactly one of the value fields
 * is meaningful for a given `type`; `simpleValue` doubles as the ref target when
 * `isRef` is true.
 */
export interface StepParameter {
  /** `simple` / `content` / `group` / `numberSet` (StepParameterTypes). */
  type: string;
  /** True = `simpleValue` references a parameter in the data section. */
  isRef: boolean;
  simpleValue: string;
  contentValue?: ContentItem[];
  groupValue?: StepParameters;
  numberSetValue?: NumberSet;
}

/** Named parameters; insertion order is the serialization order (StepParameters.cs). */
export type StepParameters = Map<string, StepParameter>;

/** A custom question script step (Step.cs). */
export interface Step {
  /** Step type (StepTypes); default `showContent`. */
  type: string;
  parameters: StepParameters;
}

/** A custom question script (Script.cs). */
export interface Script {
  steps: Step[];
}

/** A game question (Question.cs). */
export interface Question {
  /** Base price; `-1` marks an empty question (Question.InvalidPrice). */
  price: number;
  /** Question type name (QuestionTypes); `''` = round default. */
  typeName: string;
  info: Info;
  script?: Script;
  parameters: StepParameters;
  /** Right answers; may be empty (serialized as `<right />`). */
  right: string[];
  wrong: string[];
}

/** A package theme (Theme.cs). */
export interface Theme {
  name: string;
  info: Info;
  questions: Question[];
}

/** A game round (Round.cs). */
export interface Round {
  name: string;
  /** Round type (RoundTypes); default `standart`. */
  type: string;
  info: Info;
  themes: Theme[];
}

/**
 * A registered package author (AuthorInfo.cs). The C# writer emits all five
 * fields unconditionally, so absent fields normalize to `''` on read.
 */
export interface AuthorInfo {
  id: string;
  name: string;
  secondName: string;
  surname: string;
  country: string;
  city: string;
}

/** A registered package source (SourceInfo.cs). Fields normalize like AuthorInfo. */
export interface SourceInfo {
  id: string;
  author: string;
  title: string;
  year: number;
  publish: string;
  city: string;
}

/** Global authors/sources registry (GlobalData.cs, v5+). */
export interface GlobalData {
  authors: AuthorInfo[];
  sources: SourceInfo[];
}

/** A SIGame package (Package.cs). */
export interface SiqPackage {
  name: string;
  version: number;
  /** GUID string assigned on creation; `''` when absent. */
  id: string;
  /** Age/region restriction, e.g. `12+`; `''` when absent. */
  restriction: string;
  /** Free-form creation date, typically `dd.MM.yyyy`; `''` when absent. */
  date: string;
  publisher: string;
  contactUri: string;
  /** 0–10; values <= 0 are not serialized. */
  difficulty: number;
  /** Logo link, usually `@<imageName>`; `''` when absent. */
  logo: string;
  /** e.g. `ru-RU`, `en-US`; `''` when absent. */
  language: string;
  /** Mirrors the `quality.marker` zip entry (SIDocument.cs). Not part of content.xml. */
  hasQualityControl: boolean;
  tags: string[];
  global: GlobalData;
  info: Info;
  rounds: Round[];
  /**
   * Attributes of the `<package>` element that the C# model does not know
   * (e.g. `generator`), preserved in document order and re-emitted on save.
   */
  unknownAttributes: Map<string, string>;
}

/** Hashes of media files, keyed `Collection/fileName` (FileHashInfoList.cs). */
export type FileHashes = Map<string, string>;
