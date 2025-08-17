(() => {
  // --- Referencias DOM (coinciden con tu index.html) ---
  const boardEl = document.getElementById('board');
  const cells = Array.from(boardEl.querySelectorAll('.cell'));
  const btnReset = document.getElementById('btn-reset');
  const diagToggle = document.getElementById('diag-toggle');
  const modeSelect = document.getElementById('mode');

  const messageEl = document.getElementById('message');
  const phaseEl = document.getElementById('phase');
  const turnEl = document.getElementById('turn');
  const remXEl = document.getElementById('rem-x');
  const remOEl = document.getElementById('rem-o');

  // --- Constantes del juego ---
  const LINES = [
    [0,1,2],[3,4,5],[6,7,8],
    [0,3,6],[1,4,7],[2,5,8],
    [0,4,8],[2,4,6],
  ];
  const LIMIT = 3;

  // --- Estado ---
  let board = Array(9).fill(null); // 'X' | 'O' | null
  let current = 'X';
  let placed = { X: 0, O: 0 };
  let selectedIndex = null;
  let gameOver = false;
  let mode = 'pvp'; // 'pvp' | 'cpu'

  // --- Utilidades UI ---
  function isPlacementPhase(){ return placed.X < LIMIT || placed.O < LIMIT; }
  function setMessage(txt=''){ messageEl.textContent = txt; }
  function updateUI(){
    cells.forEach((cell, idx) => {
      const v = board[idx];
      cell.textContent = v ? v : '';
      if (v) cell.setAttribute('data-owner', v);
      else cell.removeAttribute('data-owner');
      cell.classList.remove('win','highlight');
    });
    phaseEl.textContent = 'Fase: ' + (isPlacementPhase() ? 'Colocación' : 'Movimiento');
    turnEl.textContent = 'Turno: ' + current;
    turnEl.classList.toggle('turn-x', current==='X');
    turnEl.textContent = 'Turno: ' + current;
    turnEl.classList.toggle('turn-o', current==='O');
    remXEl.textContent = String(LIMIT - placed.X);
    remOEl.textContent = String(LIMIT - placed.O);
  }

  // --- Conversión índice <-> fila/col ---
  function toRC(i){ return [Math.floor(i/3), i%3]; }
  function fromRC(r,c){ return r*3 + c; }

  // Vecinos según interruptor de diagonales
  function neighbors(idx){
    const [r,c] = toRC(idx);
    const allowDiag = diagToggle.checked;
    const deltas = allowDiag
      ? [-1,0,1].flatMap(dr => [-1,0,1].map(dc => [dr,dc])).filter(([dr,dc]) => !(dr===0 && dc===0))
      : [[-1,0],[1,0],[0,-1],[0,1]];
    const nbs = [];
    for(const [dr,dc] of deltas){
      const nr = r + dr, nc = c + dc;
      if(nr>=0 && nr<3 && nc>=0 && nc<3){
        nbs.push(fromRC(nr,nc));
      }
    }
    return nbs;
  }

  // --- Lógica de victoria ---
  function checkWin(player){
    return LINES.find(line => line.every(i => board[i] === player)) || null;
  }

  function endGame(player, line){
    gameOver = true;
    setMessage(`¡${player} gana!`);
    if(line){ line.forEach(i => cells[i].classList.add('win')); }
  }

  // --- Colocación / Movimiento manual (jugador humano) ---
  function tryPlace(idx){
    if(board[idx] !== null) return false;
    if(placed[current] >= LIMIT) return false;
    board[idx] = current;
    placed[current]++;
    const w = checkWin(current);
    if(w){ endGame(current, w); }
    else { current = current === 'X' ? 'O' : 'X'; }
    return true;
  }

  function clearHighlights(){ cells.forEach(c => c.classList.remove('highlight')); }
  function highlightMoves(fromIdx){
    clearHighlights();
    neighbors(fromIdx).forEach(i => { if(board[i]===null) cells[i].classList.add('highlight'); });
  }

  function trySelectOrMove(idx){
    const owner = board[idx];
    // Seleccionar propia
    if(owner === current){
      selectedIndex = idx;
      highlightMoves(idx);
      setMessage(`Seleccionaste una ${current}.`);
      return false;
    }
    // Mover a adyacente vacío
    if(selectedIndex !== null && owner === null){
      const nbs = neighbors(selectedIndex);
      if(nbs.includes(idx)){
        board[idx] = current;
        board[selectedIndex] = null;
        clearHighlights();
        selectedIndex = null;

        const w = checkWin(current);
        if(w){ endGame(current, w); }
        else { current = current === 'X' ? 'O' : 'X'; setMessage(''); }
        return true;
      } else {
        setMessage('Movimiento no válido. Debe ser a una celda adyacente.');
      }
    }
    return false;
  }

  function onCellClick(e){
    if(gameOver) return;
    if(mode === 'cpu' && current === 'O') return; // en CPU, O juega sola
    const idx = Number(e.currentTarget.dataset.idx);
    let moved = false;
    if(isPlacementPhase()) moved = tryPlace(idx);
    else moved = trySelectOrMove(idx);
    updateUI();
    // Turno IA si corresponde
    if(moved && mode === 'cpu' && !gameOver) setTimeout(aiMove, 450);
  }

  function reset(){
    board = Array(9).fill(null);
    current = 'X';
    placed = { X: 0, O: 0 };
    selectedIndex = null;
    gameOver = false;
    clearHighlights();
    setMessage('');
    updateUI();
  }

  // --- Helpers IA ---
  function emptyCells(){ return board.map((v,i)=>v===null?i:null).filter(i=>i!==null); }
  function getAllMoves(player){
    // Solo se usa en fase de movimiento (3 fichas)
    const froms = board.map((v,i)=>v===player?i:null).filter(i=>i!==null);
    const opts = [];
    froms.forEach(f=>{
      neighbors(f).forEach(t=>{
        if(board[t]===null) opts.push([f,t]);
      });
    });
    return opts;
  }
  function wouldWinAfterMove(player, from, to){
    const b = [...board];
    b[to] = player; b[from] = null;
    return LINES.some(line => line.every(i => b[i]===player));
  }
  function wouldWinAfterPlace(player, to){
    const b = [...board];
    b[to] = player;
    return LINES.some(line => line.every(i => b[i]===player));
  }
  function performAiPlace(idx){
    // current es 'O' al llamar
    tryPlace(idx); // gestiona victoria y cambio de turno
    updateUI();
  }
  function performAiMove(from,to){
    board[to] = 'O';
    board[from] = null;
    const w = checkWin('O');
    if(w){ endGame('O', w); }
    else { current = 'X'; }
    updateUI();
  }

  // --- IA COMPETITIVA ---
  function aiMove(){
    if(gameOver || current !== 'O') return;

    // Fase de colocación
    if(isPlacementPhase()){
      // 1) Ganar ahora
      for(const line of LINES){
        const vals = line.map(i=>board[i]);
        if(vals.filter(v=>v==='O').length===2 && vals.includes(null)){
          const idx = line[vals.indexOf(null)];
          performAiPlace(idx); return;
        }
      }
      // 2) Bloquear a X
      for(const line of LINES){
        const vals = line.map(i=>board[i]);
        if(vals.filter(v=>v==='X').length===2 && vals.includes(null)){
          const idx = line[vals.indexOf(null)];
          performAiPlace(idx); return;
        }
      }
      // 3) Centro
      if(board[4]===null){ performAiPlace(4); return; }
      // 4) Esquinas
      const corners = [0,2,6,8].filter(i=>board[i]===null);
      if(corners.length){ performAiPlace(corners[Math.floor(Math.random()*corners.length)]); return; }
      // 5) Lados
      const sides = [1,3,5,7].filter(i=>board[i]===null);
      if(sides.length){ performAiPlace(sides[Math.floor(Math.random()*sides.length)]); return; }
      return;
    }

    // Fase de movimiento
    const myMoves = getAllMoves('O');
    if(myMoves.length===0) return;

    // 1) Mover para ganar ya
    for(const [f,t] of myMoves){
      if(wouldWinAfterMove('O', f, t)){ performAiMove(f,t); return; }
    }

    // 2) Bloquear cualquier victoria inmediata de X
    const xMoves = getAllMoves('X');
    const threatTargets = new Set();
    for(const [xf,xt] of xMoves){
      if(wouldWinAfterMove('X', xf, xt)) threatTargets.add(xt);
    }
    if(threatTargets.size){
      // Intentar ocupar una de esas celdas críticas
      for(const [f,t] of myMoves){
        if(threatTargets.has(t)){ performAiMove(f,t); return; }
      }
    }

    // 3) Preferir el centro si puedo moverme allí
    for(const [f,t] of myMoves){
      if(t===4){ performAiMove(f,t); return; }
    }

    // 4) Heurística: crear 2-en-línea con hueco
    function scoreMove(f,t){
      const b = [...board]; b[t]='O'; b[f]=null;
      let score = 0;
      // Bonus por centro/esquinas
      if(t===4) score += 3;
      if([0,2,6,8].includes(t)) score += 1;
      // +2 por cada línea con 2 'O' y 1 vacío
      for(const line of LINES){
        const vals = line.map(i=>b[i]);
        if(vals.filter(v=>v==='O').length===2 && vals.includes(null)) score += 2;
      }
      // Pequeño castigo si habilita victoria inmediata de X
      // (si X pudiera ganar en su siguiente movimiento)
      const xOpts = [];
      const xFroms = b.map((v,i)=>v==='X'?i:null).filter(i=>i!==null);
      xFroms.forEach(fr=>{
        neighbors(fr).forEach(to=>{
          if(b[to]===null) xOpts.push([fr,to]);
        });
      });
      for(const [xf,xt] of xOpts){
        const bb = [...b]; bb[xt]='X'; bb[xf]=null;
        if(LINES.some(line => line.every(i=>bb[i]==='X'))) score -= 3;
      }
      return score;
    }

    let best = null, bestScore = -Infinity;
    for(const move of myMoves){
      const s = scoreMove(...move);
      if(s > bestScore){ bestScore = s; best = move; }
    }
    if(best){ performAiMove(...best); return; }

    // 5) Último recurso: movimiento válido aleatorio
    const [rf,rt] = myMoves[Math.floor(Math.random()*myMoves.length)];
    performAiMove(rf,rt);
  }

  // --- Eventos ---
  cells.forEach(btn => btn.addEventListener('click', onCellClick));
  btnReset.addEventListener('click', reset);
  diagToggle.addEventListener('change', () => { if(selectedIndex !== null) highlightMoves(selectedIndex); });
  if(modeSelect){
    modeSelect.addEventListener('change', () => {
      mode = modeSelect.value; // 'pvp' | 'cpu'
      reset();
    });
    mode = modeSelect.value || 'pvp';
  }

  // Init
  updateUI();
})();
