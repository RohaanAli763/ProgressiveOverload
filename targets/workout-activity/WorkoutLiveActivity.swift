import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

private let defaultPalette = WorkoutAttributes.Palette(
  surface: 0x151A21, text: 0xF5F8FC, muted: 0xABB7C7, accent: 0xC1FC57, islandAccent: 0xC1FC57
)

private extension Color {
  init(rgb: UInt32) {
    self.init(
      red: Double((rgb >> 16) & 0xff) / 255,
      green: Double((rgb >> 8) & 0xff) / 255,
      blue: Double(rgb & 0xff) / 255
    )
  }
}

struct WorkoutLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: WorkoutAttributes.self) { context in
      let palette = context.state.palette ?? defaultPalette
      LockScreenView(title: context.attributes.title, state: context.state, palette: palette)
        .activityBackgroundTint(Color(rgb: palette.surface))
        .activitySystemActionForegroundColor(Color(rgb: palette.accent))
    } dynamicIsland: { context in
      let state = context.state
      let accent = Color(rgb: (state.palette ?? defaultPalette).islandAccent)
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Label(context.attributes.title, systemImage: "dumbbell.fill")
            .font(.caption.bold())
            .lineLimit(1)
        }
        DynamicIslandExpandedRegion(.trailing) {
          Text(state.startedAt, style: .timer)
            .font(.caption.monospacedDigit())
            .lineLimit(1)
            .minimumScaleFactor(0.7)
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
          VStack(spacing: 4) {
            if let end = state.restEndAt {
              RestRow(end: end, total: state.restTotal, accent: accent)
              RestButtons(accent: accent)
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
        ClockText(state: state, accent: accent).frame(maxWidth: 48)
      } minimal: {
        ClockText(state: state, accent: accent)
      }
      .keylineTint(accent)
    }
  }
}

// Rest countdown while resting, otherwise the elapsed workout time. Both tick on their own.
private struct ClockText: View {
  let state: WorkoutAttributes.ContentState
  let accent: Color

  var body: some View {
    Group {
      if let end = state.restEndAt {
        Text(timerInterval: min(Date(), end)...end, countsDown: true)
          .font(.caption.monospacedDigit())
          .foregroundStyle(accent)
      } else {
        Text(state.startedAt, style: .timer).monospacedDigit()
      }
    }
    .lineLimit(1)
    .minimumScaleFactor(0.7)
  }
}

private struct RestRow: View {
  let end: Date
  let total: Int
  let accent: Color

  var body: some View {
    let start = end.addingTimeInterval(-Double(max(total, 1)))
    HStack(spacing: 8) {
      Text("Rest")
        .font(.caption.bold())
        .foregroundStyle(accent)
        .lineLimit(1)
      ProgressView(timerInterval: start...end, countsDown: true) { EmptyView() } currentValueLabel: { EmptyView() }
        .progressViewStyle(.linear)
        .tint(accent)
        .accessibilityHidden(true)
      Text(timerInterval: min(Date(), end)...end, countsDown: true)
        .font(.subheadline.bold().monospacedDigit())
        .lineLimit(1)
        .minimumScaleFactor(0.7)
        .multilineTextAlignment(.trailing)
        .frame(width: 60, alignment: .trailing)
    }
  }
}

// -15 / +15 / Skip: buttons on the Live Activity need iOS 17. On 16 the countdown still shows.
private struct RestButtons: View {
  let accent: Color

  var body: some View {
    if #available(iOS 17.0, *) {
      HStack(spacing: 8) {
        Button(intent: AdjustRestIntent(delta: -15)) { Text("−15s").frame(maxWidth: .infinity) }
        Button(intent: AdjustRestIntent(delta: 15)) { Text("+15s").frame(maxWidth: .infinity) }
        Button(intent: SkipRestIntent()) { Text("Skip").frame(maxWidth: .infinity) }
      }
      .font(.footnote.bold())
      .buttonStyle(.bordered)
      .controlSize(.small)
      .lineLimit(1)
      .tint(accent)
    }
  }
}

private struct LockScreenView: View {
  let title: String
  let state: WorkoutAttributes.ContentState
  let palette: WorkoutAttributes.Palette

  var body: some View {
    let accent = Color(rgb: palette.accent)
    VStack(alignment: .leading, spacing: state.restEndAt == nil ? 8 : 4) {
      HStack {
        Label(title, systemImage: "dumbbell.fill")
          .font(.subheadline.bold()).foregroundStyle(accent).lineLimit(1)
        Spacer()
        Text(state.startedAt, style: .timer)
          .font(.subheadline.monospacedDigit())
          .foregroundStyle(Color(rgb: palette.muted))
          .lineLimit(1)
          .minimumScaleFactor(0.7)
          .frame(maxWidth: 70, alignment: .trailing)
      }
      Text(state.current ?? "All sets done").font(.headline).lineLimit(1)
      if let end = state.restEndAt {
        RestRow(end: end, total: state.restTotal, accent: accent)
        RestButtons(accent: accent)
      } else {
        Text(subtitle).font(.caption).foregroundStyle(Color(rgb: palette.muted)).lineLimit(1)
      }
    }
    .foregroundStyle(Color(rgb: palette.text))
    .padding(.horizontal, 14)
    .padding(.vertical, state.restEndAt == nil ? 14 : 10)
  }

  private var subtitle: String {
    if let next = state.next { return "Next: \(next) · \(state.doneSets)/\(state.totalSets) sets" }
    return "\(state.doneSets)/\(state.totalSets) sets"
  }
}
