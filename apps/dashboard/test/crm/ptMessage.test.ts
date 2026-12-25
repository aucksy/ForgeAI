/** R-1267: the ready message to a member after the desk books or cancels a personal-training session. */
import { describe, expect, it } from 'vitest';

import { ptMessage, type PtSession } from '../../src/crm/logic/ptMessage';
import { ptTellPhone } from '../../src/crm/ui/PtTellSheet';

const GYM = { name: 'Iron Temple' };
const S: PtSession = { memberName: 'Mr. Asha Verma', trainerName: 'Rohit Sharma', day: '2026-10-17', start: 1020, length: 60 };

describe('ptMessage', () => {
  it('booked, in English: who, with whom, the day and both times', () => {
    expect(ptMessage('booked', S, GYM)).toBe(
      'Hi Asha, your personal training session with Rohit Sharma is booked for Saturday 17 Oct, 5 pm to 6 pm. If you cannot come, please tell us in advance.\n– Iron Temple',
    );
  });
  it('cancelled, with half hours and a gym that has no name yet', () => {
    expect(ptMessage('cancelled', { ...S, start: 690, length: 30 }, { name: 'My Gym' })).toBe(
      'Hi Asha, your personal training session with Rohit Sharma on Saturday 17 Oct, 11:30 am to 12 noon, is cancelled. Message us to pick another time.\n– Your gym',
    );
  });
  it('Hindi, and both with one sign at the end', () => {
    const hi = ptMessage('booked', S, GYM, 'hi');
    expect(hi).toBe(
      'नमस्ते Asha जी, Rohit Sharma के साथ आपका पर्सनल ट्रेनिंग सेशन बुक हो गया है: शनिवार 17 अक्टूबर, शाम 5 बजे से शाम 6 बजे तक। अगर आप न आ सकें, तो कृपया हमें पहले से बता दें।\n– Iron Temple',
    );
    const both = ptMessage('booked', S, GYM, 'both');
    expect(both.endsWith(hi)).toBe(true);
    expect(both.split('– Iron Temple')).toHaveLength(2);
    expect(ptMessage('cancelled', S, GYM, 'hi')).toContain('कैंसल हो गया है');
  });
  it('a member who left is not asked to pick another time', () => {
    expect(ptMessage('cancelled', { ...S, gone: true }, GYM)).toMatch(/is cancelled\.\n– Iron Temple$/);
    expect(ptMessage('cancelled', { ...S, gone: true }, GYM, 'hi')).not.toContain('मैसेज');
  });
  it('a member with no name is still greeted', () => {
    expect(ptMessage('booked', { ...S, memberName: ' ' }, GYM)).toMatch(/^Hi, your personal training/);
  });
});

it('ptTellPhone: only a full mobile of a member on the list', () => {
  const members = [
    { id: 'm1', phone: '+919829011111' },
    { id: 'm2', phone: '98290' },
  ];
  expect(ptTellPhone(members, 'm1')).toBe('+919829011111');
  expect(ptTellPhone(members, 'm2')).toBeNull();
  expect(ptTellPhone(members, 'gone')).toBeNull();
});
