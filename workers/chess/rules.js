import {Chess} from 'chess.js'
export const opposite = c => c === 'w' ? 'b' : 'w'
export const colour = c => c === 'w' ? 'White' : 'Black'
export function replay(moves) {
  const game = new Chess()
  for (const move of moves) play(game,move)
  return game
}
export function play(game,uci) {
  if (typeof uci !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) throw Error('Invalid move')
  return game.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]})
}
export function result(game) {
  if (game.isCheckmate()) return colour(opposite(game.turn()))+' wins by checkmate'
  if (game.isStalemate()) return 'Draw by stalemate'
  if (game.isInsufficientMaterial()) return 'Draw by insufficient material'
  if (game.isThreefoldRepetition()) return 'Draw by repetition'
  if (game.isDrawByFiftyMoves()) return 'Draw by the fifty-move rule'
  return ''
}
