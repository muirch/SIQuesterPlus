/**
 * Well-known string constants of the SIQ format.
 *
 * Values are exact ports of the C# reference (si/src/Common/SIPackages/Core/*.cs and
 * CollectionNames.cs). Do not change a value without checking the reference first.
 */

/** Question type names (Core/QuestionTypes.cs). */
export const QuestionTypes = {
  /** Default (inherits the round's default question type). */
  Default: '',
  Simple: 'simple',
  /** Reserved replacement name for `simple`. */
  WithButton: 'withButton',
  Stake: 'stake',
  StakeAll: 'stakeAll',
  Secret: 'secret',
  SecretPublicPrice: 'secretPublicPrice',
  SecretNoQuestion: 'secretNoQuestion',
  NoRisk: 'noRisk',
  /** Reserved replacement name for `noRisk`. */
  ForYourself: 'forYourself',
  ForAll: 'forAll',
} as const;

export type QuestionType = (typeof QuestionTypes)[keyof typeof QuestionTypes];

/** Legacy (v4) question type names, auto-upgraded on load (Core/QuestionTypes.cs internals). */
export const LegacyQuestionTypes = {
  /** Upgrades to `stake`. */
  Auction: 'auction',
  /** Upgrades to `secret`/`secretPublicPrice`/`secretNoQuestion` depending on params. */
  Cat: 'cat',
  /** Extended `cat`; same upgrade rules. */
  BagCat: 'bagcat',
  /** Upgrades to `noRisk`. */
  Sponsored: 'sponsored',
} as const;

/** Round type names (Core/RoundTypes.cs). */
export const RoundTypes = {
  /** Standard question-table round. Note the intentional spelling. */
  Standart: 'standart',
  /** Reserved replacement name for `standart`. */
  Table: 'table',
  /** Final round (theme list). */
  Final: 'final',
  /** Reserved replacement name for `final`. */
  ThemeList: 'themeList',
} as const;

export type RoundType = (typeof RoundTypes)[keyof typeof RoundTypes];

/** Content item types (Core/ContentTypes.cs). */
export const ContentTypes = {
  Text: 'text',
  Image: 'image',
  Audio: 'audio',
  Video: 'video',
  Html: 'html',
} as const;

export type ContentType = (typeof ContentTypes)[keyof typeof ContentTypes];

/** Content placements (Core/ContentPlacements.cs). */
export const ContentPlacements = {
  /** Main screen (game table): text, image, video, html. */
  Screen: 'screen',
  /** Showman replic: text only. */
  Replic: 'replic',
  /** Invisible background: audio only. */
  Background: 'background',
} as const;

export type ContentPlacement = (typeof ContentPlacements)[keyof typeof ContentPlacements];

/** Legacy (v4) atom types found in `scenario` elements (Core/AtomTypes.cs). */
export const AtomTypes = {
  Text: 'text',
  /** Oral text → upgrades to text content with `replic` placement. */
  Oral: 'say',
  Image: 'image',
  /** Audio → upgrades to audio content with `background` placement. */
  Audio: 'voice',
  AudioNew: 'audio',
  Video: 'video',
  Html: 'html',
  /** Separates question content from answer content. */
  Marker: 'marker',
} as const;

/** Step parameter container types (Core/StepParameterTypes.cs). */
export const StepParameterTypes = {
  Simple: 'simple',
  Content: 'content',
  Group: 'group',
  /** Simple-typed value with number-set syntax: `N` or `[min;max]` or `[min;max]/step`. */
  NumberSet: 'numberSet',
} as const;

export type StepParameterType = (typeof StepParameterTypes)[keyof typeof StepParameterTypes];

/** Well-known question parameter names (Core/QuestionParameterNames.cs). */
export const QuestionParameterNames = {
  Question: 'question',
  Answer: 'answer',
  AnswerType: 'answerType',
  AnswerOptions: 'answerOptions',
  AnswerDeviation: 'answerDeviation',
  Theme: 'theme',
  Price: 'price',
  SelectionMode: 'selectionMode',
  AnswerDuration: 'answerDuration',
} as const;

/** Well-known script step types (Core/StepTypes.cs). */
export const StepTypes = {
  SetAnswerType: 'setAnswerType',
  ShowContent: 'showContent',
  AskAnswer: 'askAnswer',
  SetAnswerer: 'setAnswerer',
  AnnouncePrice: 'announcePrice',
  SetPrice: 'setPrice',
  SetTheme: 'setTheme',
  /** Finish question as if the active player answered right. */
  Accept: 'accept',
} as const;

/** Well-known step parameter names (Core/StepParameterNames.cs). */
export const StepParameterNames = {
  Content: 'content',
  Mode: 'mode',
  Select: 'select',
  /** Note: upstream constant is spelled `StakeVisibity`; the value is what matters. */
  StakeVisibility: 'stakeVisibility',
  FallbackRefId: 'fallbackRefId',
  Type: 'type',
  Options: 'options',
  Duration: 'duration',
} as const;

/** Well-known step parameter values (Core/StepParameterValues.cs). */
export const StepParameterValues = {
  FallbackStepIdRef_Right: 'right',
  AskAnswerMode_Button: 'button',
  AskAnswerMode_Direct: 'direct',
  SetAnswererMode_Stake: 'stake',
  SetAnswererMode_Current: 'current',
  SetAnswererMode_ByCurrent: 'byCurrent',
  SetAnswererMode_All: 'all',
  SetAnswererSelect_AllPossible: 'allPossible',
  SetAnswererSelect_Highest: 'highest',
  SetAnswererSelect_Any: 'any',
  SetAnswererSelect_ExceptCurrent: 'exceptCurrent',
  SetAnswererStakeVisibility_Visible: 'visible',
  SetAnswererStakeVisibility_Hidden: 'hidden',
  SetPriceMode_Multiply: 'multiply',
  SetPriceMode_Select: 'select',
  SetAnswerTypeType_Text: 'text',
  SetAnswerTypeType_Number: 'number',
  SetAnswerTypeType_Point: 'point',
  SetAnswerTypeType_Select: 'select',
  SetAnswerTypeType_ManagedByClient: 'client',
} as const;

/** Answer input types (values of the `answerType` question parameter). */
export const AnswerTypes = {
  Text: StepParameterValues.SetAnswerTypeType_Text,
  Number: StepParameterValues.SetAnswerTypeType_Number,
  Point: StepParameterValues.SetAnswerTypeType_Point,
  Select: StepParameterValues.SetAnswerTypeType_Select,
  ManagedByClient: StepParameterValues.SetAnswerTypeType_ManagedByClient,
} as const;

export type AnswerType = (typeof AnswerTypes)[keyof typeof AnswerTypes];

/** Media collection (zip folder) names (CollectionNames.cs). */
export const CollectionNames = {
  Texts: 'Texts',
  Images: 'Images',
  Audio: 'Audio',
  Video: 'Video',
  Html: 'Html',
} as const;

export type MediaCollectionName = Exclude<
  (typeof CollectionNames)[keyof typeof CollectionNames],
  'Texts'
>;

/** Maps a content type to its media collection name (CollectionNames.TryGetCollectionName). */
export function collectionNameForContentType(contentType: string): MediaCollectionName | undefined {
  switch (contentType) {
    case ContentTypes.Image:
      return CollectionNames.Images;
    case ContentTypes.Audio:
      return CollectionNames.Audio;
    case ContentTypes.Video:
      return CollectionNames.Video;
    case ContentTypes.Html:
      return CollectionNames.Html;
    default:
      return undefined;
  }
}

/** Maps a media collection name to its content type (CollectionNames.TryGetContentType). */
export function contentTypeForCollectionName(collectionName: string): ContentType | undefined {
  switch (collectionName) {
    case CollectionNames.Images:
      return ContentTypes.Image;
    case CollectionNames.Audio:
      return ContentTypes.Audio;
    case CollectionNames.Video:
      return ContentTypes.Video;
    case CollectionNames.Html:
      return ContentTypes.Html;
    default:
      return undefined;
  }
}

/** The XML namespace of content.xml's root `package` element. */
export const SIQ_XML_NAMESPACE = 'https://github.com/VladimirKhil/SI/blob/master/assets/siq_5.xsd';

/** Current package format version (Package.DefaultVersion). Serialized as `version="5"`. */
export const SIQ_VERSION = 5;

/** Price value marking a question as "empty" (Question.InvalidPrice). */
export const INVALID_PRICE = -1;
