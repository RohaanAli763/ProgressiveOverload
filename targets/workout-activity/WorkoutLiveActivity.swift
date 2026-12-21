import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

private let accent = Color(red: 0.77, green: 1.0, blue: 0.2)

struct WorkoutLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: WorkoutAttributes.self) { context in
      LockScreenView(title: context.attributes.title, state: context.state)
        .activityBackgroundTint(Color.black.opacity(0.85))
        .activitySystemActionForegroundColor(accent)
    } dynamicIsland: { context in
      let state = context.state
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Label(context.attributes.title, systemImage: "dumbbell.fill")
            .font(.caption.bold())
            .lineLimit(1)
        }
        DynamicIslandExpandedRegion(.trailing) {
          Text(state.startedAt, style: .timer)
            .font(.caption.monospacedDigit())
            .frame(maxWidth: 64, alignment: .trailing)
        }
        DynamicIslandExpandedRegion(.center) {
          if let current = state.current {
            Text(current).font(.headline).lineLimit(1)
          } else {
            Text("All sets done").font(.headline)
          }
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(spacing: 8) {
            if let end = state.restEndAt {
              RestRow(end: end, total: state.restTotal)
              RestButtons()
            } else if let next = state.next {
              Text("Next: \(next) · \(state.doneSets)/\(state.totalSets) sets")
                .font(.caption).foregroundStyle(.secondary).lineLimit(1)
            } else {
              Text("\(state.doneSets)/\(state.totalSets) sets")
                .font(.caption).foregroundStyle(.secondary)
            }
          }
        }
      } compactLeading: {
        Image(systemName: "dumbbell.fill").foregroundStyle(accent)
      } compactTrailing: {
        ClockText(state: state).frame(maxWidth: 48)
      } minimal: {
        ClockText(state: state)
      }
      .keylineTint(accent)
    }
  }
}

// Rest countdown while resting, otherwise the elapsed workout time. Both tick on their own.
private struct ClockText: View {
  let state: WorkoutAttributes.ContentState

  var body: some View {
    if let end = state.restEndAt {
      Text(timerInterval: min(Date(), end)...end, countsDown: true)
        .monospacedDigit().foregroundStyle(accent)
    } else {
      Text(state.startedAt, style: .timer).monospacedDigit()
    }
  }
}

private struct RestRow: View {
  let end: Date
  let total: Int

  var body: some View {
    let start = end.addingTimeInterval(-Double(max(total, 1)))
    VStack(spacing: 4) {
      HStack {
        Text("Rest").font(.caption.bold()).foregroundStyle(accent)
        Spacer()
        Text(timerInterval: min(Date(), end)...end, countsDown: true)
          .font(.title3.bold().monospacedDigit())
          .multilineTextAlignment(.trailing)
      }
      ProgressView(timerInterval: min(start, end)...end, countsDown: true) { EmptyView() } currentValueLabel: { EmptyView() }
        .tint(accent)
    }
  }
}

// -15 / +15 / Skip: buttons on the Live Activity need iOS 17. On 16 the countdown still shows.
private struct RestButtons: View {
  var body: some View {
    if #available(iOS 17.0, *) {
      HStack(spacing: 8) {
        Button(intent: AdjustRestIntent(delta: -15)) { Text("−15s").frame(maxWidth: .infinity) }
        Button(intent: AdjustRestIntent(delta: 15)) { Text("+15s").frame(maxWidth: .infinity) }
        Button(intent: SkipRestIntent()) { Text("Skip").frame(maxWidth: .infinity) }
      }
      .font(.footnote.bold())
      .buttonStyle(.bordered)
      .tint(accent)
    }
  }
}

private struct LockScreenView: View {
  let title: String
  let state: WorkoutAttributes.ContentState

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack {
        Label(title, systemImage: "dumbbell.fill")
          .font(.subheadline.bold()).foregroundStyle(accent).lineLimit(1)
        Spacer()
        Text(state.startedAt, style: .timer)
          .font(.subheadline.monospacedDigit()).foregroundStyle(.secondary)
          .frame(maxWidth: 70, alignment: .trailing)
      }
      if let current = state.current {
        Text(current).font(.headline).lineLimit(1)
        Text(subtitle).font(.caption).foregroundStyle(.secondary).lineLimit(1)
      } else {
        Text("All sets done").font(.headline)
        Text("\(state.doneSets)/\(state.totalSets) sets").font(.caption).foregroundStyle(.secondary)
      }
      if let end = state.restEndAt {
        RestRow(end: end, total: state.restTotal)
        RestButtons()
      }
    }
    .padding(14)
  }

  private var subtitle: String {
    if let next = state.next { return "Next: \(next) · \(state.doneSets)/\(state.totalSets) sets" }
    return "\(state.doneSets)/\(state.totalSets) sets"
  }
}
