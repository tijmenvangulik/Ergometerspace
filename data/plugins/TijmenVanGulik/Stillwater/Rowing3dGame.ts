/**
 * Shows the open source 3D rowing game Stillwater and lets the ergometer move the boat.
 * Game by traverseda (AGPL-3.0): https://traverseda.github.io/rowing/
 *
 * The game runs in an iframe, in the widget or in a separate window for a second screen. This plugin sends it the rowing data with
 * postMessage, see "External control API" in the README of the game. The game answers with a "ready" message each time
 * it is (re)loaded.
 */
namespace tijmenvangulik_rowing3d {

    /** the web site of the game. Must support the external control API. To change it, see README.md */
    const GAME_URL = 'https://tijmenvangulik.github.io/rowing3d/';
    /** lets the game listen to this plugin */
    const CONTROL = '?control=external';
    const WIDGET_ID = 'tijmenvangulik_rowing3d_game';
    const ORIGINAL_URL = 'https://traverseda.github.io/rowing/';
    /** the source of the game at GAME_URL, the license requires this link */
    const SOURCE_URL = 'https://github.com/tijmenvangulik/rowing3d';
    const WINDOW_NAME = 'ergometerspace_stillwater';
    const DEFAULT_WIDTH = 6;
    const DEFAULT_HEIGHT = 14;
    /** a number, because the const enum pm3.StrokePhase does not exist when the app runs */
    const DRIVE = 2;

    interface GameWindow extends Window {
        sendToGame(message: any, origin: string): void;
    }

    class Rowing3dWidget extends ergometerWidgets.ErgometerWidget {
        /** the game, in the widget or in the separate window */
        private _frame: HTMLIFrameElement;
        private _window: GameWindow;
        private _windowTimer: number;
        /** the query and hash of the game, which contain the chosen map */
        private _place = CONTROL;
        private _strokeData: pm3.StrokeData;
        private _strokeCount = 0;
        /** the monitor sends stroke phases, otherwise the strokes come from the stroke count */
        private _hasPhases = false;
        private _messageHandler = (event: MessageEvent) => this.gameMessage(event);
        private _fullScreenHandler = () => this.fullScreenChanged();
        private _keyHandler = (event: KeyboardEvent) => {
            if (event.key == 'Escape' && this.$container) this.setFilled(false);
        };

        private _closeHandler = () => this.closeWindow();

        constructor(controller: dashboard.Controller) {
            super(controller);
            this.caption = '3D rowing game Stillwater';
            this.defaultWidth = DEFAULT_WIDTH;
            this.defaultHeight = DEFAULT_HEIGHT;
        }

        public initControl() {
            super.initControl();
            this.$container.append(`
              <div class="rowing3d">
                <div class="rowing3d-start" style="background-image:linear-gradient(#0c1e2b66,#0c1e2bcc),url('${GAME_URL}thumbnails/Aurora.jpg')">
                  <div class="rowing3d-info">The game runs in a separate window.</div>
                  <button type="button" class="btn btn-primary btn-lg rowing3d-play"><i class="ti-player-play"></i> <span>Start the 3D game</span></button>
                  <button type="button" class="btn btn-default btn-lg rowing3d-open"><i class="ti-external-link"></i> <span>Open in a separate window</span></button>
                  <div class="rowing3d-credit">
                    <b>Stillwater</b>, game by traverseda:
                    <a href="${ORIGINAL_URL}" target="_blank" rel="noopener">traverseda.github.io/rowing</a><br>
                    Open source (AGPL-3.0): <a href="${SOURCE_URL}" target="_blank" rel="noopener">source code</a>
                  </div>
                </div>
                <button type="button" class="rowing3d-window" title="Open in a separate window" aria-label="Open in a separate window"><i class="ti-external-link"></i></button>
                <button type="button" class="rowing3d-fullscreen" title="Full screen" aria-label="Full screen"><i class="ti-arrows-maximize"></i></button>
              </div>`);
            this.$container.find('.rowing3d-play').on('click', () => this.startGame());
            this.$container.find('.rowing3d-fullscreen').on('click', () => this.toggleFullScreen());
            this.$container.find('.rowing3d-open, .rowing3d-window').on('click', () => this.openWindow());
            //on a phone the app would go to the background
            if (utilities.isCordova() || utilities.isMobileBrowser())
                this.$container.find('.rowing3d-open, .rowing3d-window').remove();
            this.showState();
        }

        public loaded() {
            super.loaded();
            pm3.monitor.pubsubs.subStrokeDataUpdate(this, this.strokeDataUpdate);
            pm3.monitor.pubsubs.subNewStrokePhase(this, this.newStrokePhase);
            window.addEventListener('message', this._messageHandler);
            document.addEventListener('fullscreenchange', this._fullScreenHandler);
            document.addEventListener('keydown', this._keyHandler);
            window.addEventListener('pagehide', this._closeHandler);
        }

        public beforeUnload() {
            super.beforeUnload();
            pm3.monitor.pubsubs.unsubStrokeDataUpdate(this, this.strokeDataUpdate);
            pm3.monitor.pubsubs.unsubNewStrokePhase(this, this.newStrokePhase);
            window.removeEventListener('message', this._messageHandler);
            document.removeEventListener('fullscreenchange', this._fullScreenHandler);
            document.removeEventListener('keydown', this._keyHandler);
            window.removeEventListener('pagehide', this._closeHandler);
            this.closeWindow();
            if (this.isFullScreen()) document.exitFullscreen();
            this.removeFrame();
        }

        //------------------------------- the game -------------------------------
        private startGame() {
            if (this._frame && !this._window) return;
            this.closeWindow();
            this._frame = this.createFrame(document);
            this.$container.find('.rowing3d').prepend(this._frame);
            this.showState();
        }

        private createFrame(doc: Document): HTMLIFrameElement {
            const frame = doc.createElement('iframe');
            frame.title = '3D rowing game Stillwater';
            frame.setAttribute('allow', 'autoplay; xr-spatial-tracking; gamepad');
            frame.src = GAME_URL + this._place;
            return frame;
        }

        private removeFrame() {
            if (!this._frame) return;
            this._frame.remove();
            this._frame = null;
        }

        /** opens the game in a separate window, or brings that window to the front */
        private openWindow() {
            if (this._window && !this._window.closed) {
                this._window.focus();
                return;
            }
            const gameWindow = <GameWindow>window.open('', WINDOW_NAME, 'popup,width=1280,height=800');
            if (!gameWindow) {
                app.showTopError('The browser blocked the window of the 3D game. Allow pop-ups for this web site and try again.');
                return;
            }
            if (this.isFullScreen()) document.exitFullscreen();
            this.setFilled(false);
            this.removeFrame();
            this._window = gameWindow;
            this.fillWindow(gameWindow);
            //also when the user reloads the window, which makes it empty
            this._windowTimer = window.setInterval(() => {
                if (this._window.closed || !this.gameWindow) this.closeWindow();
            }, 1000);
            this.showState();
        }

        /** the window is an empty page of the app: put the game and a full screen button in it */
        private fillWindow(gameWindow: GameWindow) {
            const doc = gameWindow.document;
            doc.open();
            doc.write(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>3D rowing game Stillwater</title><style>
                body {margin:0; overflow:hidden; background:#0c1e2b;}
                iframe {display:block; width:100vw; height:100vh; border:0;}
                button {position:fixed; right:10px; bottom:10px; padding:10px 16px; font:15px sans-serif; color:#fff7e6; background:#102942cc; border:1px solid #ffffff66; border-radius:22px; cursor:pointer;}
              </style></head><body><button type="button">Full screen</button></body></html>`);
            doc.close();
            //the game only accepts messages from the window around it, so the function must belong to that window
            const script = doc.createElement('script');
            script.textContent = 'function sendToGame(message, origin) { frames[0].postMessage(message, origin); }';
            doc.head.appendChild(script);
            gameWindow.addEventListener('message', this._messageHandler);

            const button = doc.querySelector('button');
            if (!doc.fullscreenEnabled) button.remove();
            button.addEventListener('click', () => {
                if (doc.fullscreenElement) doc.exitFullscreen();
                else doc.documentElement.requestFullscreen().catch((error) => console.warn(error));
            });
            doc.addEventListener('fullscreenchange', () => {
                button.textContent = doc.fullscreenElement ? 'Exit full screen' : 'Full screen';
            });
            this._frame = this.createFrame(doc);
            doc.body.prepend(this._frame);
        }

        private closeWindow() {
            if (!this._window) return;
            clearInterval(this._windowTimer);
            this._window.close();
            this._window = null;
            this._frame = null;
            this.showState();
        }

        private showState() {
            if (!this.$container) return;
            const separate = !!this._window;
            const inWidget = !!this._frame && !separate;
            this.$container.find('.rowing3d-start').toggle(!inWidget);
            this.$container.find('.rowing3d-info').toggle(separate);
            this.$container.find('.rowing3d-window').toggle(inWidget);
            this.$container.find('.rowing3d-fullscreen').toggle(!separate);
            this.$container.find('.rowing3d-play span').text(separate ? 'Back to the widget' : 'Start the 3D game');
            this.$container.find('.rowing3d-open span').text(separate ? 'Show window' : 'Open in a separate window');
        }

        private get gameWindow(): Window {
            return this._frame && this._frame.contentWindow;
        }

        private gameMessage(event: MessageEvent) {
            if (!this.gameWindow || event.source !== this.gameWindow || event.origin !== new URL(GAME_URL).origin) return;
            const message = event.data;
            if (!message || message.source !== 'stillwater' || message.type !== 'ready') return;
            if (typeof message.place == 'string' && message.place.charAt(0) == '?') this._place = message.place;
            this.sendData();
        }

        private send(message: { [name: string]: any }) {
            if (!this.gameWindow) return;
            message.target = 'stillwater';
            const origin = new URL(GAME_URL).origin;
            if (this._window) this._window.sendToGame(message, origin);
            else this.gameWindow.postMessage(message, origin);
        }

        private sendData() {
            const data = this._strokeData;
            if (!data) return;
            this.send({
                type: 'data',
                speed: data.speed || 0,
                distance: data.distance || 0
            });
        }

        //------------------------------- rowing data -------------------------------
        public strokeDataUpdate(strokeData: pm3.StrokeData) {
            this._strokeData = strokeData;
            this.sendData();
            const count = strokeData.strokeCount || 0;
            if (!this._hasPhases && count > this._strokeCount) this.send({type: 'stroke'});
            this._strokeCount = count;
        }

        public newStrokePhase(phase: pm3.StrokePhase, duration: number) {
            if (<number>phase != DRIVE) return;
            this._hasPhases = true;
            this.send({type: 'stroke'});
        }

        //------------------------------- full screen -------------------------------
        private get gameElement(): HTMLElement {
            return this.$container.find('.rowing3d')[0];
        }

        private isFullScreen(): boolean {
            return !!document.fullscreenElement && document.fullscreenElement === this.gameElement;
        }

        private toggleFullScreen() {
            this.startGame();
            const element = this.gameElement;
            if (this.isFullScreen()) document.exitFullscreen();
            else if (element.classList.contains('rowing3d-filled')) this.setFilled(false);
            else {
                //the iPhone has no full screen for a part of a page and some browsers in an app never answer:
                //fill the window of the app
                const fill = () => {
                    if (this._frame && !this.isFullScreen()) this.setFilled(true);
                };
                if (!element.requestFullscreen) fill();
                else {
                    const timer = setTimeout(fill, 1000);
                    element.requestFullscreen().then(() => clearTimeout(timer), () => {
                        clearTimeout(timer);
                        fill();
                    });
                }
            }
        }

        private setFilled(filled: boolean) {
            $(this.gameElement).toggleClass('rowing3d-filled', filled);
            this.$container.toggleClass('rowing3d-filled-widget', filled);
            this.fullScreenChanged();
        }

        private fullScreenChanged() {
            if (!this.$container || !this.gameElement) return;
            if (this.isFullScreen() && this.gameElement.classList.contains('rowing3d-filled')) this.setFilled(false);
            const active = this.isFullScreen() || this.gameElement.classList.contains('rowing3d-filled');
            const text = active ? 'Exit full screen' : 'Full screen';
            this.$container.find('.rowing3d-fullscreen').attr({title: text, 'aria-label': text})
                .find('i').attr('class', active ? 'ti-x' : 'ti-arrows-maximize');
        }
    }

    class Rowing3dPlugin extends ExternalPlugin {
        private _addTimer: number;

        public init() {
            dashboard.widgetRegistry().register(Rowing3dWidget, WIDGET_ID, '3D rowing game Stillwater',
                [ergometerWidgets.MENU_ANIMATION_WIDGET_GROUP],
                'Row through the 3D world of the game Stillwater. The boat goes as fast as you row and follows the route by itself.');
            //the widgets of the dashboard are created after the plugin is loaded
            this._addTimer = window.setTimeout(() => this.addFirstWidget(), 500);
        }

        /** after the first installation: put the widget at the bottom of the current dashboard */
        private addFirstWidget() {
            const controller = app.dashboardController;
            //these settings exist when the widget was on a dashboard before, then the user decides
            if (!controller.grid || controller.findWidget(WIDGET_ID) || localStorage.getItem(`dashboard_${WIDGET_ID}_settingsWidget`)) return;
            //the saved positions are also right on a phone, which shows all widgets below each other
            let bottom = 0;
            controller.forEachWidget((widget) => {
                const position = widget.readSettingsFromControl();
                bottom = Math.max(bottom, (position.y || 0) + (position.height || DEFAULT_HEIGHT));
            });
            const width = controller.gridColumnCount > 0 ? Math.min(DEFAULT_WIDTH, controller.gridColumnCount) : DEFAULT_WIDTH;
            const widget = controller.newWidget(WIDGET_ID, true, {x: 0, y: bottom, width: width, height: DEFAULT_HEIGHT});
            //in edit mode the app saves the dashboard when the user leaves it
            widget.saveState();
            if (!controller.modifyMode) {
                controller.saveState();
                controller.pubsubs.pubDashboardChanged(controller);
            }
            widget.containterElement.scrollIntoView({behavior: 'smooth', block: 'center'});
        }

        public remove() {
            clearTimeout(this._addTimer);
            dashboard.widgetRegistry().deregister(WIDGET_ID);
        }
    }

    var plugin = new Rowing3dPlugin();
}
