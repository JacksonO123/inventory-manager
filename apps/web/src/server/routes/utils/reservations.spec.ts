import { redactBorrowerNames } from './reservations';

const mine = { id: '1', borrower: 'u1', borrowerName: 'Alice', borrowerEmail: 'alice@example.com' };
const theirs = {
  id: '2',
  borrower: 'u2',
  borrowerName: 'Bob',
  borrowerEmail: 'bob@example.com'
};

describe('redactBorrowerNames', () => {
  it('returns the reservations unchanged when the viewer can see all names', () => {
    const input = [mine, theirs];

    expect(redactBorrowerNames(input, 'u1', true)).toBe(input);
  });

  it("keeps the viewer's own name and email and removes everyone else's", () => {
    const result = redactBorrowerNames([mine, theirs], 'u1', false);

    expect(result[0]).toEqual(mine);
    expect(result[1]!.borrowerName).toBeUndefined();
    expect(result[1]!.borrowerEmail).toBeUndefined();
    expect(result[1]!.borrower).toBe('u2');
  });

  it('does not mutate the input reservations', () => {
    redactBorrowerNames([mine, theirs], 'u1', false);

    expect(theirs.borrowerName).toBe('Bob');
    expect(theirs.borrowerEmail).toBe('bob@example.com');
  });

  it('returns an empty array for no reservations', () => {
    expect(redactBorrowerNames([], 'u1', false)).toEqual([]);
  });
});
