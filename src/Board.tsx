import React, { useState, useRef, useEffect } from 'react';
import './Board.css';

import PF from 'pathfinding';
import type { Building, Unit, BoardProps } from './types';

// Terrain types
type TerrainType = 'water' | 'terrain' | 'sand' | 'trees' | 'mine';

// Generate the initial map with grouped terrain features
function generateMap(rows: number, cols: number): TerrainType[][] {
  // Start with terrain everywhere
  const map: TerrainType[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => 'terrain')
  );

  // Helper to place a patch of a terrain type
  function placePatch(type: TerrainType, centerRow: number, centerCol: number, patchRows: number, patchCols: number) {
    for (let r = Math.max(0, centerRow - Math.floor(patchRows / 2)); r < Math.min(rows, centerRow + Math.ceil(patchRows / 2)); r++) {
      for (let c = Math.max(0, centerCol - Math.floor(patchCols / 2)); c < Math.min(cols, centerCol + Math.ceil(patchCols / 2)); c++) {
        map[r][c] = type;
      }
    }
  }
  // Add grouped patches of resources
  // Place water
  for (let i = 0; i < 2; i++) {
    placePatch('water',
      Math.floor(rows * 0.2 + Math.random() * rows * 0.6),
      Math.floor(cols * 0.2 + Math.random() * cols * 0.6),
      3 + Math.floor(Math.random() * 3),
      6 + Math.floor(Math.random() * 4)
    );
  }
  // Place sand
  for (let i = 0; i < 2; i++) {
    placePatch('sand',
      Math.floor(rows * 0.2 + Math.random() * rows * 0.6),
      Math.floor(cols * 0.2 + Math.random() * cols * 0.6),
      3 + Math.floor(Math.random() * 3),
      6 + Math.floor(Math.random() * 4)
    );
  }
  // Place trees
  for (let i = 0; i < 3; i++) {
    placePatch('trees',
      Math.floor(rows * 0.1 + Math.random() * rows * 0.8),
      Math.floor(cols * 0.1 + Math.random() * cols * 0.8),
      3 + Math.floor(Math.random() * 3),
      3 + Math.floor(Math.random() * 3)
    );
  }
  // Place mines
  for (let i = 0; i < 2; i++) {
    placePatch('mine',
      Math.floor(rows * 0.2 + Math.random() * rows * 0.6),
      Math.floor(cols * 0.2 + Math.random() * cols * 0.6),
      2 + Math.floor(Math.random() * 2),
      2 + Math.floor(Math.random() * 2)
    );
  }
  return map;
}

  // Place a river or lagoon (water)
const Board: React.FC<BoardProps> = ({
  rows,
  cols,
  blockSize = 32,
  minZoom = 0.5,
  maxZoom = 2.5,
}) => {
  // --- All logic and hooks from previous steps ---
  const [map, setMap] = useState<TerrainType[][]>(() => generateMap(rows, cols));
  const [zoom, setZoom] = useState(1);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [selected, setSelected] = useState<
    | { type: 'main' | 'house'; row: number; col: number }
    | { type: 'unit'; unitIdx: number }
    | { type: 'terrain'; row: number; col: number }
    | null
  >(null);
  const [units, setUnits] = useState<Unit[]>([]);
  // Track resource amount for each resource block: key = `${row},${col}`
  const [resourceBlocks, setResourceBlocks] = useState<Record<string, number>>({});
  const [gameTime, setGameTime] = useState(0);
  const boardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let found = false;
    for (let r = Math.floor(rows / 2) - 2; r < Math.floor(rows / 2) + 2 && !found; r++) {
      for (let c = Math.floor(cols / 2) - 2; c < Math.floor(cols / 2) + 2 && !found; c++) {
        if (map[r] && map[r][c] === 'terrain') {
          setBuildings([{ type: 'main', row: r, col: c }]);
          found = true;
        }
      }
    }
  }, [map, rows, cols]);

  useEffect(() => {
    const interval = setInterval(() => setGameTime(t => t + 1), 1000);
    return () => clearInterval(interval);
  }, []);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    let newZoom = zoom;
    if (e.deltaY < 0) {
      newZoom = Math.min(zoom + 0.1, maxZoom);
    } else {
      newZoom = Math.max(zoom - 0.1, minZoom);
    }
    setZoom(Number(newZoom.toFixed(2)));
  };

  useEffect(() => {
    const newMap = generateMap(rows, cols);
    setMap(newMap);
    setUnits([]);
    setSelected(null);
    setBuildings([]);
    // Initialize resource blocks
    const newResourceBlocks: Record<string, number> = {};
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (['water', 'trees', 'mine'].includes(newMap[r][c])) {
          newResourceBlocks[`${r},${c}`] = 1000;
        }
      }
    }
    setResourceBlocks(newResourceBlocks);
  }, [rows, cols]);

  const handleBlockClick = (rIdx: number, cIdx: number) => {
    const building = buildings.find(b => b.row === rIdx && b.col === cIdx);
    if (building) {
      setSelected({ type: building.type, row: rIdx, col: cIdx });
      return;
    }
    const unitIdx = units.findIndex(u => u.row === rIdx && u.col === cIdx);
    if (unitIdx !== -1) {
      setSelected({ type: 'unit', unitIdx });
      return;
    }
    // If a peasant is selected and user clicks a resource, assign gather order
    if (
      selected && selected.type === 'unit' &&
      ['water', 'trees', 'mine'].includes(map[rIdx][cIdx]) &&
      resourceBlocks[`${rIdx},${cIdx}`] > 0
    ) {
      const unit = units[selected.unitIdx];
      const main = buildings.find(b => b.type === 'main');
      if (!main) return;
      const pathToResource = findPath(map, unit.row, unit.col, rIdx, cIdx, buildings, units);
      const pathToMain = findPath(map, rIdx, cIdx, main.row, main.col, buildings, units);
      if (pathToResource && pathToMain) {
        const newUnits = units.map((u, idx) =>
          idx === selected.unitIdx
            ? {
                ...u,
                path: pathToResource.slice(1),
                loopTarget: { row: rIdx, col: cIdx, terrain: map[rIdx][cIdx] },
                state: 'moving',
                progress: 0,
                carrying: null,
              } as Unit
            : u
        );
        setUnits(newUnits);
        setSelected(null); // Deselect after assigning order
        return;
      }
    }
    // Otherwise, select terrain if empty
    if (map[rIdx][cIdx] === 'terrain' && !buildings.some(b => b.row === rIdx && b.col === cIdx) && !units.some(u => u.row === rIdx && u.col === cIdx)) {
      setSelected({ type: 'terrain', row: rIdx, col: cIdx });
      return;
    }
    setSelected(null);
  };

  const handleBlockRightClick = (e: React.MouseEvent, rIdx: number, cIdx: number) => {
    e.preventDefault();
    if (!selected || selected.type !== 'unit') return;
    const unit = units[selected.unitIdx];
    const terrain = map[rIdx][cIdx];
    if (terrain === 'water' || terrain === 'trees' || terrain === 'mine') {
      const main = buildings.find(b => b.type === 'main');
      if (!main) return;
      const pathToResource = findPath(map, unit.row, unit.col, rIdx, cIdx, buildings, units);
      const pathToMain = findPath(map, rIdx, cIdx, main.row, main.col, buildings, units);
      if (pathToResource && pathToMain) {
        const newUnits = units.map((u, idx) =>
          idx === selected.unitIdx
            ? {
                ...u,
                path: pathToResource.slice(1),
                loopTarget: { row: rIdx, col: cIdx, terrain },
                state: 'moving',
                progress: 0,
                carrying: null,
              } as Unit
            : u
        );
        setUnits(newUnits);
      }
    }
  };

  const handleBuildHouse = () => {
    if (!selected || selected.type !== 'terrain') return;
    setBuildings([...buildings, { type: 'house', row: selected.row, col: selected.col }]);
    setSelected(null);
  };

  const handleCreatePeasant = () => {
    const main = buildings.find(b => b.type === 'main');
    if (!main) return;
    const directions = [
      [0, 1], [1, 0], [0, -1], [-1, 0],
      [1, 1], [1, -1], [-1, 1], [-1, -1],
    ];
    for (const [dr, dc] of directions) {
      const nr = main.row + dr;
      const nc = main.col + dc;
      if (
        nr >= 0 && nr < rows &&
        nc >= 0 && nc < cols &&
        map[nr][nc] === 'terrain' &&
        !buildings.some(b => b.row === nr && b.col === nc) &&
        !units.some(u => u.row === nr && u.col === nc)
      ) {
        setUnits([...units, { type: 'peasant', row: nr, col: nc, state: 'idle', progress: 0, carrying: null }]);
        break;
      }
    }
  };

  const handleUnitClick = (unitIdx: number) => {
    setSelected({ type: 'unit', unitIdx });
  };

  // Peasant gather/deliver loop
  useEffect(() => {
    const interval = setInterval(() => {
      setUnits(prevUnits => prevUnits.map((u, idx) => {
        if (u.type !== 'peasant') return u;
        // Moving to resource
        if (u.state === 'moving' && u.path && u.path.length > 0) {
          const [next, ...rest] = u.path;
          return { ...u, row: next.row, col: next.col, path: rest };
        }
        // Arrived at resource, start gathering
        if (u.state === 'moving' && (!u.path || u.path.length === 0) && u.loopTarget) {
          return { ...u, state: 'gathering', progress: 0 };
        }
        // Gathering
        if (u.state === 'gathering' && u.loopTarget) {
          const newProgress = (u.progress ?? 0) + 0.2; // 5s to gather (interval is 1s/5=0.2)
          if (newProgress >= 1) {
            // Check if resource still available
            const key = `${u.loopTarget.row},${u.loopTarget.col}`;
            if (resourceBlocks[key] && resourceBlocks[key] > 0) {
              setResourceBlocks(rb => ({ ...rb, [key]: rb[key] - 1 }));
              // Find main building
              const main = buildings.find(b => b.type === 'main');
              if (!main) return u;
              const pathToMain = findPath(map, u.row, u.col, main.row, main.col, buildings, prevUnits);
              return { ...u, state: 'returning', path: pathToMain ? pathToMain.slice(1) : undefined, progress: 0 };
            } else {
              // Resource depleted
              return { ...u, state: 'idle', loopTarget: undefined, progress: 0 };
            }
          }
          return { ...u, progress: newProgress };
        }
        // Returning to main
        if (u.state === 'returning' && u.path && u.path.length > 0) {
          const [next, ...rest] = u.path;
          return { ...u, row: next.row, col: next.col, path: rest };
        }
        // Arrived at main, deliver, then go back to resource if not depleted
        if (u.state === 'returning' && (!u.path || u.path.length === 0) && u.loopTarget) {
          const key = `${u.loopTarget.row},${u.loopTarget.col}`;
          if (resourceBlocks[key] && resourceBlocks[key] > 0) {
            const pathToResource = findPath(map, u.row, u.col, u.loopTarget.row, u.loopTarget.col, buildings, prevUnits);
            return { ...u, state: 'moving', path: pathToResource ? pathToResource.slice(1) : undefined, progress: 0 };
          } else {
            // Resource depleted
            return { ...u, state: 'idle', loopTarget: undefined, progress: 0 };
          }
        }
        return u;
      }));
    }, 1000); // 1s per move
    return () => clearInterval(interval);
  }, [map, buildings, resourceBlocks]);
  // Use pathfinding.js for pathfinding
  function findPath(
    map: TerrainType[][],
    startR: number,
    startC: number,
    endR: number,
    endC: number,
    buildings: Building[],
    units: Unit[]
  ): { row: number; col: number }[] | null {
    // 0 = walkable, 1 = blocked
    const gridMatrix = map.map((row, r) =>
      row.map((cell, c) => {
        // Only terrain is walkable
        if (cell !== 'terrain' && !(r === endR && c === endC)) return 1;
        // Block buildings and units except for the target
        if (buildings.some(b => b.row === r && b.col === c && !(r === endR && c === endC))) return 1;
        if (units.some(u => u.row === r && u.col === c && !(r === endR && c === endC))) return 1;
        return 0;
      })
    );
    const grid = new PF.Grid(gridMatrix[0].length, gridMatrix.length, gridMatrix);
    const finder = new PF.AStarFinder();
    const path = finder.findPath(startC, startR, endC, endR, grid); // pathfinding.js uses (x, y)
    if (!path || path.length === 0) return null;
    // Convert [x, y] to {row, col}
    return path.map(([c, r]) => ({ row: r, col: c }));
  }

  // --- UI rendering block ---
  return (
    <div
      className="board-container"
      ref={boardRef}
      onWheel={handleWheel}
      style={{
        overflow: 'auto',
        width: '100%',
        height: '100%',
        touchAction: 'none',
      }}
    >
      {/* Top bar with resources and timer */}
      <div>
        {map.map((row, rIdx) => (
          <div key={rIdx} style={{ display: 'flex' }}>
            {row.map((terrain, cIdx) => {
              const building = buildings.find(b => b.row === rIdx && b.col === cIdx);
              const unitIdx = units.findIndex(u => u.row === rIdx && u.col === cIdx);
              const unit = unitIdx !== -1 ? units[unitIdx] : null;
              const isSelected =
                (selected && selected.type === 'unit' && unitIdx === selected.unitIdx) ||
                (selected && (selected.type === 'main' || selected.type === 'house') && building && building.type === selected.type && building.row === selected.row && building.col === selected.col) ||
                (selected && selected.type === 'terrain' && selected.row === rIdx && selected.col === cIdx);
              let isPath = false;
              if (selected && selected.type === 'unit' && units[selected.unitIdx].path) {
                isPath = units[selected.unitIdx].path!.some(p => p.row === rIdx && p.col === cIdx);
              }
              // Show resource amount overlay
              let resourceAmount: number | undefined = undefined;
              if (['water', 'trees', 'mine'].includes(terrain)) {
                resourceAmount = resourceBlocks[`${rIdx},${cIdx}`];
              }
              return (
                <div
                  key={`${rIdx}-${cIdx}`}
                  className={`block block-${terrain}${building ? ' block-main' : ''}${unit ? ' block-unit' : ''}${isSelected ? ' block-selected' : ''}${isPath ? ' block-path' : ''}`}
                  style={{
                    width: blockSize * zoom,
                    height: blockSize * zoom,
                    position: 'relative',
                    cursor: building ? 'pointer' : unit ? 'pointer' : map[rIdx][cIdx] === 'terrain' ? 'pointer' : 'default',
                    boxShadow: isSelected ? '0 0 0 3px #ff0' : undefined,
                    outline: isPath ? '2px solid #0ff' : undefined,
                    zIndex: isSelected ? 2 : 1,
                  }}
                  title={terrain}
                  onClick={() => {
                    if (building) handleBlockClick(rIdx, cIdx);
                    else if (unit) handleUnitClick(unitIdx);
                    else if (map[rIdx][cIdx] === 'terrain') handleBlockClick(rIdx, cIdx);
                  }}
                  onContextMenu={unit ? (e) => handleBlockRightClick(e, rIdx, cIdx) : undefined}
                >
                  {building && (
                    <span style={{
                      position: 'absolute',
                      left: '50%',
                      top: '50%',
                      transform: 'translate(-50%, -50%)',
                      fontWeight: 'bold',
                      color: '#fff',
                      fontSize: `${blockSize * zoom * 0.6}px`,
                      pointerEvents: 'none',
                    }}>{building.type === 'main' ? '🏰' : '🏠'}</span>
                  )}
                  {unit && (
                    <span style={{
                      position: 'absolute',
                      left: '50%',
                      top: '50%',
                      transform: 'translate(-50%, -50%)',
                      fontWeight: 'bold',
                      color: '#fff',
                      fontSize: `${blockSize * zoom * 0.5}px`,
                      pointerEvents: 'none',
                    }}>🧑‍🌾</span>
                  )}
                {unit && unit.progress && unit.progress > 0 && (
                  <div style={{
                    position: 'absolute',
                    left: '10%',
                    bottom: 2,
                    width: '80%',
                    height: 6,
                    background: '#222',
                    border: '1px solid #555',
                    borderRadius: 3,
                    overflow: 'hidden',
                  }}>
                    <div style={{
                      width: `${unit.progress * 100}%`,
                      height: '100%',
                      background: '#4caf50',
                    }} />
                  </div>
                )}
                {resourceAmount !== undefined && resourceAmount > 0 && (
                  <span style={{
                    position: 'absolute',
                    right: 2,
                    top: 2,
                    background: 'rgba(0,0,0,0.7)',
                    color: '#fff',
                    fontSize: '0.7em',
                    padding: '1px 4px',
                    borderRadius: 3,
                  }}>{resourceAmount}</span>
                )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {selected && selected.type === 'main' && (
        <div
          style={{
            position: 'fixed',
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(30,30,30,0.97)',
            borderTop: '2px solid #444',
            padding: '16px 0',
            display: 'flex',
            justifyContent: 'center',
            zIndex: 1000,
            boxShadow: '0 -2px 8px #000a',
          }}
        >
          <button
            style={{
              fontSize: '1.2rem',
              padding: '10px 24px',
              margin: '0 12px',
              borderRadius: '8px',
              border: 'none',
              background: '#4caf50',
              color: '#fff',
              fontWeight: 'bold',
              cursor: 'pointer',
              boxShadow: '0 2px 6px #0003',
              transition: 'background 0.2s',
            }}
            onClick={handleCreatePeasant}
          >
            Create Peasant 🧑‍🌾
          </button>
        </div>
      )}
      {selected && selected.type === 'terrain' && (
        <div
          style={{
            position: 'fixed',
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(30,30,30,0.97)',
            borderTop: '2px solid #444',
            padding: '16px 0',
            display: 'flex',
            justifyContent: 'center',
            zIndex: 1000,
            boxShadow: '0 -2px 8px #000a',
          }}
        >
          <button
            style={{
              fontSize: '1.2rem',
              padding: '10px 24px',
              margin: '0 12px',
              borderRadius: '8px',
              border: 'none',
              background: '#2196f3',
              color: '#fff',
              fontWeight: 'bold',
              cursor: 'pointer',
              boxShadow: '0 2px 6px #0003',
              transition: 'background 0.2s',
            }}
            onClick={handleBuildHouse}
          >
            Build House 🏠
          </button>
        </div>
      )}
    </div>

  );
};

export default Board;
