import Foundation

/// The set the watch shows next: the first row, in the phone's order, that this watch has not logged yet. nil = no
/// workout is open, the member needs MettleUp Plus, or no row is left.
///
/// The exercise is compared too, not only the set: two exercises may use the same set key.
func nextRow(state: PhoneState?, outbox: Outbox) -> LinkRow? {
  guard let state, state.lock == nil, let workout = state.workout else { return nil }
  return workout.rows.first { !outbox.holds(workout: workout.id, row: $0) }
}
