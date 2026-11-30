import React from 'react';
// Reproduce EXACTLY what the JSX compiler emits for the real source:
//   <T>
//     Enter email of new{' '}
//     <span className="text-primary font-bold">
//       Org <Var>{memberName}</Var>
//     </span>
//   </T>
// In React's automatic JSX runtime, "Enter email of new{' '}" -> the text and the
// string expression. Let's see how Babel/Next compiles it by checking children count.
// We test the two candidate structures and print children arrays.
const T = (p) => React.createElement('T', null, ...React.Children.toArray(p.children).map(c => c));
function ProbeA() { // candidate 1: merged trailing space
  return React.createElement(T, null, 'Enter email of new ', React.createElement('span', { className: 'text-primary font-bold' }, 'Org ', React.createElement('Var', null, 'X')));
}
// Use Babel to compile the real source to see ground truth.
import { transformSync } from '/Users/jacksonotto/code/inventory-manager/node_modules/.pnpm/@babel+core@7.29.13/node_modules/@babel/core/lib/index.js';
