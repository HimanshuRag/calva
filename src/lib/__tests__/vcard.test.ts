import { describe, expect, it } from 'vitest';
import { parseVCards, serializeContactsBundle, serializeContactToVCard } from '../vcard';
import type { Contact } from '../../types';

describe('vCard (.vcf) parser and serializer', () => {
  it('round-trips a contact with emails, phones, org, and groups', () => {
    const contact: Contact = {
      id: 'cnt-test-1',
      addressBookId: 'default-ab',
      fullName: 'Ada Lovelace',
      firstName: 'Ada',
      lastName: 'Lovelace',
      organization: 'Analytical Engines Ltd',
      title: 'Mathematician',
      emails: [{ type: 'work', value: 'ada@engines.org' }],
      phones: [{ type: 'mobile', value: '+44 20 7946 0958' }],
      address: '10 St James Square, London',
      birthday: '1815-12-10',
      website: 'https://engines.org',
      notes: 'First programmer',
      groups: ['Engineering', 'VIP'],
    };

    const vcf = serializeContactToVCard(contact);
    expect(vcf).toContain('BEGIN:VCARD');
    expect(vcf).toContain('FN:Ada Lovelace');

    const parsed = parseVCards(vcf, 'default-ab');
    expect(parsed).toHaveLength(1);
    expect(parsed[0].fullName).toBe('Ada Lovelace');
    expect(parsed[0].organization).toBe('Analytical Engines Ltd');
    expect(parsed[0].emails[0]).toEqual({ type: 'work', value: 'ada@engines.org' });
    expect(parsed[0].phones[0]).toEqual({ type: 'mobile', value: '+44 20 7946 0958' });
    expect(parsed[0].groups).toEqual(['Engineering', 'VIP']);
    expect(parsed[0].birthday).toBe('1815-12-10');
  });

  it('parses multi-contact .vcf bundles', () => {
    const c1: Contact = {
      id: '1',
      addressBookId: 'ab',
      fullName: 'Alice',
      emails: [],
      phones: [],
      groups: [],
    };
    const c2: Contact = {
      id: '2',
      addressBookId: 'ab',
      fullName: 'Bob',
      emails: [],
      phones: [],
      groups: [],
    };
    const bundle = serializeContactsBundle([c1, c2]);
    const parsed = parseVCards(bundle, 'ab');
    expect(parsed.map((c) => c.fullName)).toEqual(['Alice', 'Bob']);
  });
});
