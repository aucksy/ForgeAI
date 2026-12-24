import Foundation

/// The set the watch shows next: the first row, in the phone's order, that this watch has not logged yet. nil = no
/// workout is open, the member needs MettleUp Plus, or no row is left.
///
/// The exercise is compared too, not only the set: two exercises may use the same set key.
///
/// With the phone away, a set that only the phone can log (a hold with no time) would stop him for good: it is passed
/// over when a set that the watch can log stands behind it. The phone keeps it open.
func nextRow(state: PhoneState?, outbox: Outbox, phoneNear: Bool = true) -> LinkRow? {
  guard let state, state.lock == nil, let workout = state.workout else { return nil }
  let left = workout.rows.filter { !outbox.holds(workout: workout.id, row: $0) }
  if phoneNear { return left.first }
  return left.first { !LogRules.onPhone($0) } ?? left.first
}
