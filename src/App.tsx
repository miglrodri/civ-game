import Board from './Board';

function App() {
  // Set map size
  const rows = 20;
  const cols = 30;
  // Board minZoom should fit the whole map in the viewport
  // Board blockSize default is 32, so minZoom = min(viewport/blocksize/map)
  // We'll set minZoom to fit the map in 100vw x 100vh
  const blockSize = 32;
  const minZoom = Math.min(window.innerWidth / (cols * blockSize), window.innerHeight / (rows * blockSize));

  return (
    <div style={{ width: '100vw', height: '100vh', overflow: 'hidden' }}>
      <Board rows={rows} cols={cols} blockSize={blockSize} minZoom={minZoom} />
    </div>
  );
}

export default App;
