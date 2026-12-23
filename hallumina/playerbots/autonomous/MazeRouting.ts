/*
Adapted from rs2b0t mazeGraph.ts, mazeWalk.ts and solveMaze.ts at
27e57fa331656df5a0d9b7b1cd1f4ec0c44519bb. Scene/learned edges replace its
precomputed map and direction table; native receipts remain Hallumina-owned.

MIT License

Copyright (c) 2026 N64Jive

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
export type MazeEdge={to:number;door?:unknown};
// Cardinal BFS and parent reconstruction adapted from solveRoute. Edges and
// touch stands are supplied by current native scene observation, never answers.
export function observedMazeRoute<E extends MazeEdge>(start:number,edges:(n:number)=>readonly E[],goal:(n:number)=>boolean,frontier:(n:number,distance:number)=>number|null):E[]|null {
    const queue=[start],parent=new Map<number,{from:number;edge:E}>(),dist=new Map([[start,0]]);
    let end:number|undefined,fallback:number|undefined,best=Infinity;
    for(let i=0;i<queue.length&&i<4096;i++){
        const n=queue[i];if(goal(n)){end=n;break;}
        const score=frontier(n,dist.get(n)!);if(score!==null&&score<best){best=score;fallback=n;}
        for(const edge of edges(n))if(!dist.has(edge.to)){dist.set(edge.to,dist.get(n)!+1);parent.set(edge.to,{from:n,edge});queue.push(edge.to);}
    }
    end??=fallback;if(end===undefined)return null;
    const route:E[]=[];while(end!==start){const step=parent.get(end);if(!step)return null;route.push(step.edge);end=step.from;}return route.reverse();
}
// mazeWalk's progress/still-leg distinction: a long moving leg is not stuck.
export class MazeWalkProgress {
    private last:number;private at:number;private still=0;
    constructor(tile:number,tick:number){this.last=tile;this.at=tick;}
    observe(tile:number,tick:number,hasWaypoints:boolean):'moving'|'retry'|'stalled'{
        if(tile!==this.last){this.last=tile;this.at=tick;this.still=0;return 'moving';}
        if(tick-this.at<4&&hasWaypoints)return 'moving';
        this.at=tick;return ++this.still>=3?'stalled':'retry';
    }
}
