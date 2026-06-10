import { describe, expect, it } from 'vitest';
import {
  AnswerTypes,
  CollectionNames,
  ContentPlacements,
  ContentTypes,
  DEFAULT_PACKAGE_LIMITS,
  INVALID_PRICE,
  QUALITY_FILE_EXTENSIONS,
  QUALITY_FILE_SIZE_MB,
  QuestionTypes,
  RoundTypes,
  SIQ_VERSION,
  SIQ_XML_NAMESPACE,
  collectionNameForContentType,
  contentTypeForCollectionName,
} from '../src/index.js';

describe('format constants (must match si/src/Common/SIPackages)', () => {
  it('question types', () => {
    expect(QuestionTypes.Default).toBe('');
    expect(QuestionTypes.Stake).toBe('stake');
    expect(QuestionTypes.SecretPublicPrice).toBe('secretPublicPrice');
    expect(QuestionTypes.ForAll).toBe('forAll');
  });

  it('round types keep the upstream "standart" spelling', () => {
    expect(RoundTypes.Standart).toBe('standart');
    expect(RoundTypes.Final).toBe('final');
  });

  it('content types and placements', () => {
    expect(Object.values(ContentTypes)).toEqual(['text', 'image', 'audio', 'video', 'html']);
    expect(ContentPlacements.Background).toBe('background');
  });

  it('answer types', () => {
    expect(AnswerTypes.ManagedByClient).toBe('client');
  });

  it('content type ↔ collection name mapping', () => {
    expect(collectionNameForContentType(ContentTypes.Image)).toBe(CollectionNames.Images);
    expect(collectionNameForContentType(ContentTypes.Text)).toBeUndefined();
    expect(contentTypeForCollectionName(CollectionNames.Video)).toBe(ContentTypes.Video);
    expect(contentTypeForCollectionName('Nope')).toBeUndefined();
  });

  it('limits match the C# defaults', () => {
    expect(DEFAULT_PACKAGE_LIMITS.roundCount).toBe(50);
    expect(DEFAULT_PACKAGE_LIMITS.textLength).toBe(350);
    expect(DEFAULT_PACKAGE_LIMITS.contentValueLength).toBe(1500);
    expect(QUALITY_FILE_SIZE_MB.Images).toBe(1);
    expect(QUALITY_FILE_EXTENSIONS.Audio).toEqual(['.mp3', '.opus']);
  });

  it('format identity', () => {
    expect(SIQ_VERSION).toBe(5);
    expect(SIQ_XML_NAMESPACE).toContain('siq_5.xsd');
    expect(INVALID_PRICE).toBe(-1);
  });
});
