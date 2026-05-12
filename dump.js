const fs = require('fs');
const path = require('path');

// The core files we need to inspect
const files = [
  'app/page.tsx',
  'app/layout.tsx',
  'app/globals.css',
  'package.json'
];

let dumpContent = '// --- HYPERREAD PROJECT DUMP ---\n';

files.forEach(filePath => {
  const fullPath = path.join(__dirname, filePath);
  dumpContent += `\n\n// ==========================================\n`;
  dumpContent += `// FILE: ${filePath}\n`;
  dumpContent += `// ==========================================\n\n`;
  
  if (fs.existsSync(fullPath)) {
    dumpContent += fs.readFileSync(fullPath, 'utf8');
  } else {
    dumpContent += `// [ERROR: FILE NOT FOUND]\n`;
  }
});

fs.writeFileSync('project_code.txt', dumpContent);
console.log('✅ Success! All files bundled into project_code.txt');