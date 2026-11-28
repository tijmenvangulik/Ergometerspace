---
layout: pageContent
title: Plugin reference
nav-menu: false
show_tile: false
permalink: PLUGIN_REFERENCE.html
---

# Plugin reference

How to write a plugin for Ergometer Space: the structure of a plugin, the widgets, the rowing data and the most used
parts of the API, with a list of example plugins. It is written for people and for AI chats that write plugins. The
complete API is in the TypeScript definition file
[ErgometerApp.d.ts](https://ergometer-space.org/typescripts/ErgometerApp.d.ts): only use what exists there.

Making a plugin with the AI chat you already use is explained on the [plugins page](PLUGINS.html).

## A plugin

A plugin is one TypeScript file that the app compiles as a script (target ES2015), with optional HTML and CSS.

- No `import`, `export default` or `module`: everything is in one `namespace`, with a name that no other plugin uses.
- The libraries of the app are global: jQuery 3 (`$`), Highcharts 5, OpenLayers 4 (`ol`), Bootstrap 3 and bootstrap-dialog.
- A class that extends `ExternalPlugin` registers the widgets in `init()` and removes them in `remove()`.
- The last line inside the namespace creates the plugin. The constructor of `ExternalPlugin` calls `init()`: without
  this line nothing is registered and no widget appears.
- The HTML part is added to the page when the plugin starts. Put it inside `<div style="display:none"> ... </div>` and
  prefix every id with the name of the namespace. The CSS part is added as a style sheet.

```typescript
namespace my_plugin {

    class MyWidget extends ergometerWidgets.StrokeValueWidget {
        public strokeDataUpdate(strokeData: pm3.StrokeData) {
            this.valueText = strokeData.power.toString();
        }
        public initControl() {
            super.initControl();
            this.labelText = "Power";
        }
        constructor(controller: dashboard.Controller) {
            super(controller);
            this.caption = "My power";
        }
    }

    class MyPlugin extends ExternalPlugin {
        public init() {
            dashboard.widgetRegistry().register(MyWidget, 'my_plugin_power', 'My power', [ergometerWidgets.MENU_VALUE_WIDGET_GROUP],
                'Help text of the widget');
        }
        public remove() {
            dashboard.widgetRegistry().deregister('my_plugin_power');
        }
    }

    var plugin = new MyPlugin();
}
```

## Widgets

### Registering

`dashboard.widgetRegistry().register(WidgetClass, id, caption, menuPath, helpText?)`

- `id`: unique, start it with the name of the namespace. It is saved in the dashboards of the users, so never change
  it later.
- `menuPath`: the group(s) in the "Add widgets" menu, for example `['Examples']` or one of the groups of the app:
  `ergometerWidgets.MENU_VALUE_WIDGET_GROUP` ("Values"), `MENU_GAUGE_WIDGET_GROUP` ("Gauges"),
  `MENU_CHART_WIDGET_GROUP` ("Charts"), `MENU_ROW_TOGETHER_WIDGET_GROUP` ("Row together"),
  `MENU_ANIMATION_WIDGET_GROUP` ("Animation") and `MENU_OTHER_WIDGET_GROUP` ("Other").
- There is at most one widget of an id on a dashboard.

### Base classes

| Class | Use it for |
|-------|------------|
| `ergometerWidgets.ErgometerWidget` | your own content (HTML) |
| `ergometerWidgets.ValueWidget` | a big value with a label (`valueText`, `labelText`), optional spark line and percentage chart |
| `ergometerWidgets.StrokeValueWidget` | a value widget that gets every stroke: override `strokeDataUpdate(strokeData)` |
| `ergometerWidgets.TrainingValueWidget` | a value widget that gets the workout: override `trainingDataUpdate(trainingData)` |
| `ergometerWidgets.CanvasWidget` | drawing on `this.canvas`, sized when the widget is resized |
| `ergometerWidgets.HighChartWidget` | a Highcharts chart: return the options in `getChartOptions()`, use `this.chart` |
| `ergometerWidgets.StrokeGaugeWidgetWidget` | a Highcharts gauge that gets every stroke |
| `ergometerWidgets.PowerCurveAdvisor` | your own technique advice from the force curve (see the advisor example) |

### Lifecycle

`constructor(controller)` → `initControl()` → `loaded()` → `resize()` / `themeChanged()` as needed → `beforeUnload()`
when the widget is removed.

- Every override calls `super` first: `super.initControl()`, `super.loaded()`, `super.beforeUnload()`, ...
  `super.initControl()` creates the widget on the dashboard and its element `this.$container`. Without it the widget
  does not appear.
- Build the content in `initControl()`, after `super.initControl()`, with `this.$container.append(...)` and find it with
  `this.$container.find(...)`. Never use `this.$container.html(...)` (it removes the header and close button of the
  widget) and never add content to `this.controller.$mainControl` or `document.body`.
- Subscribe to events in `loaded()` and unsubscribe every one of them in `beforeUnload()`.
- Set `this.caption`, and the size in grid cells with `this.defaultWidth` and `this.defaultHeight`, in the constructor.

### Settings

- Small settings: `localStorage`, with a key that starts with the name of the namespace.
- A settings dialog: set `this.editPropertiesVisible = true` in the constructor. The app shows a settings button and
  calls `initEditPropertiesControls(done)` once (create the dialog there and call `done()`) and `openEditProperties()`
  every time it is pressed. Create the dialog with
  `dialog.newStandardDialog({ title: '...', message: $('#<id of a div in the html part>'), onhide: () => { ... } })`.
  See the history and race values examples.

### Theme

The app has a light and a dark theme. Colours used in a canvas or chart must be read again in `themeChanged()`, for
example from `themes.themeManager.themeColors` (`backgroundColor`, `axisColor`, `primaryBrand`, ...) or
`themes.themeManager.actualTheme`. HTML that uses the classes and colours of the page follows the theme by itself.

## Rowing data and events

Events are published with `pubsubs` objects. Subscribe with the method itself, not an arrow function, otherwise it can
not be unsubscribed:

```typescript
public loaded() {
    super.loaded();
    pm3.monitor.pubsubs.subStrokeDataUpdate(this, this.strokeDataUpdate);
}
public beforeUnload() {
    super.beforeUnload();
    pm3.monitor.pubsubs.unsubStrokeDataUpdate(this, this.strokeDataUpdate);
}
```

### The monitor: `pm3.monitor.pubsubs`

| Event | Data |
|-------|------|
| `subStrokeDataUpdate` | `pm3.StrokeData`: every stroke |
| `subTrainingDataUpdate` | `pm3.TrainingData`: the workout and its state |
| `subPowerCurveUpdate` | `pm3.PowerData`: the force curve of the last stroke (`forceCurve: number[]`) |
| `subLiveForceUpdate` | `pm3.PowerData`: the force curve while the stroke is going on |
| `subNewStrokePhase` | `(phase: pm3.StrokePhase, duration: number)`: drive, recovery, ... (`pm3.StrokePhaseText[phase]`) |
| `subHistoryUpdate` | `(count: number)`: read the strokes with `pm3.monitor.getHistory(index)` and `pm3.monitor.historyCount` |
| `subStarted` / `subStopped` | the connection with the monitor |
| `subRecorderStateChange` | recording or playing back data (`pm3.RecorderState`) |

`pm3.StrokeData` has, among others: `power` (W), `splitTime` (Date, the time per 500m), `speed` (m/s),
`strokesPerMinute`, `distance` (m), `workTime` (Date), `heartRate`, `dragFactor`, `strokeCount`, `strokeDistance`,
`totCalories`, `caloriesPerHour`, `averageSpeed`, `strokesPerMinuteAverage`.

`pm3.TrainingData` has: `workoutType` (`pm3.WorkoutType`), `distance`, `duration` (Date), `workoutState`,
`workoutIntervalCount`, `intervalType`, `restTime`, `endDistance` and `endDuration` (when the workout is finished).

### Other events

| Object | Events |
|--------|--------|
| `heartRateConnection.pubsubs` | `subHeartRateUpdate`: heart rate of a Bluetooth heart rate sensor (also `heartRateConnection.heartRate`) |
| `pm3.log.pubsubs` | `subBeforeWorkoutLog`, `subWorkoutChanged`: workouts that are saved, changed or deleted |
| `pm3.paceBoat.pubsubs` | `subPaceBoatChanged` |
| `themes.themeManager.pubsubs` | `subThemeChanged` (widgets also get `themeChanged()`) |
| `ergometerServerClient.connection.pubsubs` | row together: rooms, other rowers, chat (see the race values example) |

## Saved workouts

- `pm3.log.logs` is the list of saved workouts (`pm3.WorkoutLogItem`).
- The strokes of a workout are loaded on demand: `await pm3.log.ensureDetails(item)` before reading `item.strokes`, or
  `pm3.log.withDetails(items, () => ...)` for many workouts.
- `pm3.log.registerCustomExport(this, caption, fileName, mimeType, (item) => text)` adds an export to the workout
  details (see the custom export example). Remove it in `remove()` with `pm3.log.deRegisterCustomExport(func)`.

## Useful functions (`utilities`)

| Function | Does |
|----------|------|
| `utilities.formatRelativeTime(date)` | a time as text, for example the split time or the work time |
| `utilities.speedToSplitTime(speed)` | a speed in m/s as a split time text |
| `utilities.htmlEncode(text)` | safe text for HTML |
| `utilities.speak(text)` | speaks a text (voice feedback) |
| `utilities.convertArrayOfObjectsToCSV({data})` | CSV text from a list of objects |
| `utilities.writeFile(blob, fileName)` | saves a file (also in the apps) |

Spoken texts can be translated with a class that extends `local.Messages` (see the language example).

## Testing

The play button of the code editor plays back recorded rowing data, so the widgets can be tried without rowing.
Saving the code compiles it: errors are shown with their line numbers.

## Check list

- The namespace ends with `var plugin = new <YourPlugin>();`.
- `init()` registers every widget with a menu group, `remove()` deregisters them.
- Every `initControl()`, `loaded()` and `beforeUnload()` calls `super` first.
- Content is added with `this.$container.append(...)`, never `.html(...)`.
- Every `sub...` has its `unsub...` in `beforeUnload()`.
- Only members that exist in `ErgometerApp.d.ts` are used.

## Examples

The code of each example as plain text (TypeScript, HTML and CSS in one block, the same format as the answers of the
AI), and the plugin file to install it in the app (Plugins, Add from web or Add from file).

| Example | Shows | Code | Plugin |
|---------|-------|------|--------|
| Value widgets | simple value widgets: the stroke phase, the power and the workout, with events | [ValueWidgets.txt](data/plugins/TijmenVanGulik/Examples/code/ValueWidgets.txt) | [json](data/plugins/TijmenVanGulik/Examples/ValueWidgets.json) |
| High chart widgets | a gauge and a force curve chart with Highcharts | [HighChartWidgets.txt](data/plugins/TijmenVanGulik/Examples/code/HighChartWidgets.txt) | [json](data/plugins/TijmenVanGulik/Examples/HighChartWidgets.json) |
| Race widgets | an animated boat on a canvas | [RaceWidgets.txt](data/plugins/TijmenVanGulik/Examples/code/RaceWidgets.txt) | [json](data/plugins/TijmenVanGulik/Examples/RaceWidgets.json) |
| History widget | a history chart with a settings dialog (HTML part) and saved settings | [HistoryWidget.txt](data/plugins/TijmenVanGulik/Examples/code/HistoryWidget.txt) | [json](data/plugins/TijmenVanGulik/Examples/HistoryWidget.json) |
| Language translation | translated voice feedback texts with `local.Messages` | [languageExample.txt](data/plugins/TijmenVanGulik/Examples/code/languageExample.txt) | [json](data/plugins/TijmenVanGulik/Examples/languageExample.json) |
| Power curve advisor | your own technique advice from the force curve | [advisorExample.txt](data/plugins/TijmenVanGulik/Examples/code/advisorExample.txt) | [json](data/plugins/TijmenVanGulik/Examples/advisorExample.json) |
| Map widget | a route on an OpenLayers map with the boat moving along it, loading a KML file | [MapWidget.txt](data/plugins/TijmenVanGulik/Examples/code/MapWidget.txt) | [json](data/plugins/TijmenVanGulik/Examples/MapWidget.JSON) |
| Row together race values | a table with the values of the other rowers in a room | [ExampleRaceValuesWidget.txt](data/plugins/TijmenVanGulik/Examples/code/ExampleRaceValuesWidget.txt) | [json](data/plugins/TijmenVanGulik/Examples/ExampleRaceValuesWidget.json) |
| Custom export | exports of a saved workout: Garmin TCX (with the strokes) and CSV | [CustomExportDemo.txt](data/plugins/TijmenVanGulik/Examples/code/CustomExportDemo.txt) | [json](data/plugins/TijmenVanGulik/Examples/CustomExportDemo.json) |

The full addresses of the code, for AI chats that can read the web:
`https://tijmenvangulik.github.io/Ergometerspace/data/plugins/TijmenVanGulik/Examples/code/<name>.txt`.

After an example changes, write its text file again with `node _tools/exportPluginExamples.js`.
