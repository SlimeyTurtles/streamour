import { describe, expect, it } from 'vitest';
import { friendState } from './friends';

describe('friendState', () => {
  it('describes the relationship from the viewer side', () => {
    expect(friendState('a', 'a', null)).toBe('self');
    expect(friendState('a', 'b', null)).toBe('none');
    expect(friendState('a', 'b', { requesterId: 'a', status: 'PENDING' })).toBe('requested');
    expect(friendState('a', 'b', { requesterId: 'b', status: 'PENDING' })).toBe('incoming');
    expect(friendState('a', 'b', { requesterId: 'b', status: 'ACCEPTED' })).toBe('friends');
    expect(friendState('a', 'b', { requesterId: 'a', status: 'ACCEPTED' })).toBe('friends');
  });
});
