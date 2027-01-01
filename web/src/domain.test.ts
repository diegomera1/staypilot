import { describe, expect, it } from 'vitest'
import { dateLabel, distance, matches, shift, span, usd } from './domain'

describe('Hotel calendar dates', () => {
  it('uses local days including leap years without DST drift', () => {
    expect(shift('2028-02-28', 1)).toBe('2028-02-29')
    expect(shift('2027-01-01', -1)).toBe('2026-12-31')
    expect(distance('2027-03-13', '2027-03-15')).toBe(2)
    expect(dateLabel('2027-01-01', 'en')).toBe('Jan 1')
  })
  it('excludes departure and clips both ends of the visible range', () => {
    expect(span('2028-03-01', 7, '2028-02-28', '2028-03-01')).toBeNull()
    expect(span('2028-03-01', 7, '2028-03-08', '2028-03-12')).toBeNull()
    expect(span('2028-03-01', 7, '2028-02-26', '2028-03-10')).toEqual({
      first: 0,
      length: 7,
      left: true,
      right: true,
    })
    expect(span('2028-03-01', 7, '2028-03-03', '2028-03-04')).toEqual({
      first: 2,
      length: 1,
      left: false,
      right: false,
    })
  })
  it('presents amounts as USD and handles names with accents', () => {
    expect(usd(10755)).toBe('$107.55')
    expect(matches(' sofia ', 'A1', 'Sofía Moreno')).toBe(true)
  })
})
