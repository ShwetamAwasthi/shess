window.App = window.App || {};

window.App.state = {
  fens: ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'],
  moves: [],
  headers: { White: 'White', Black: 'Black', Result: '*' },
  ply: 0,
  orientation: 'white',
  subtitles: [],
  accuracy: null
};

window.App.loadPgnIntoState = function (pgn, focusUser) {
  if (typeof Chess === 'undefined') {
    alert('chess.js failed to load. Check internet connection.');
    return false;
  }
  const game = new Chess();
  let ok = game.load_pgn(pgn);
  if (!ok) ok = game.load_pgn(pgn.replace(/\{[^}]*\}/g, ''));
  if (!ok) return false;

  const headers = game.header();
  const history = game.history({ verbose: true });
  const replay = new Chess();
  if (headers.FEN) replay.load(headers.FEN);

  const fens = [replay.fen()];
  for (let i = 0; i < history.length; i++) {
    replay.move(history[i].san);
    fens.push(replay.fen());
  }

  const st = window.App.state;
  st.fens = fens;
  st.moves = history;
  st.headers = {
    White: headers.White || 'White',
    Black: headers.Black || 'Black',
    Result: headers.Result || '*'
  };
  st.ply = 0;
  st.subtitles = [];
  st.accuracy = null;

  const blackName = st.headers.Black.toLowerCase();
  st.orientation = focusUser && blackName === focusUser.toLowerCase() ? 'black' : 'white';
  return true;
};
