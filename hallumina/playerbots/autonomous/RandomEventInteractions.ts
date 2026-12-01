import Component from '#/cache/config/Component.js';
import ObjType from '#/cache/config/ObjType.js';
import IfSetObject from '#/network/game/server/model/IfSetObject.js';
import IfSetText from '#/network/game/server/model/IfSetText.js';
import type ServerGameMessage from '#/network/game/server/ServerGameMessage.js';
import type Player from '#/engine/entity/Player.js';
import IfButtonHandler from '#/network/game/client/handler/IfButtonHandler.js';
import IfButton from '#/network/game/client/model/IfButton.js';
import ResumePauseButtonHandler from '#/network/game/client/handler/ResumePauseButtonHandler.js';
import ResumePauseButton from '#/network/game/client/model/ResumePauseButton.js';
import ScriptState from '#/engine/script/ScriptState.js';

// These inputs are exactly native client-rendering messages, captured before the
// headless transport discards them. No varps/script locals/answer state enter it.
export function solveBox(question:string,answers:readonly string[],objects:readonly string[]):number|null {
    if(answers.length!==3||objects.length!==3)return null;
    const shapes=objects.map(name=>/^macro_cube_(red|blue|yellow)(triangle|square|circle|star|halfmoon)$/.exec(name));
    if(shapes.some(s=>!s)||new Set(shapes.map(s=>s![1])).size!==3||new Set(shapes.map(s=>s![2])).size!==3)return null;
    const colour=/^What colour is the (Triangle|Square|Circle|Star|Halfmoon)\?$/.exec(question);
    const shape=/^Which shape is (Red|Blue|Yellow)\?$/.exec(question);
    const match=colour?shapes.find(s=>s![2]===colour[1].toLowerCase()):shape?shapes.find(s=>s![1]===shape[1].toLowerCase()):undefined;
    if(!match)return null;
    const expected=match[colour?1:2];
    const indices=answers.flatMap((a,i)=>a.toLowerCase()===expected?[i]:[]);
    return indices.length===1?indices[0]:null;
}
export class EventInterfaceView {
    private texts=new Map<string,string>();
    private objects=new Map<string,string>();
    reset(){this.texts.clear();this.objects.clear();}
    message(message:ServerGameMessage){
        if(!(message instanceof IfSetText)&&!(message instanceof IfSetObject))return;
        const name=Component.get(message.component)?.comName;
        if(!name?.startsWith('macro_cube:'))return;
        if(message instanceof IfSetText)this.texts.set(name,message.text);
        else this.objects.set(name,ObjType.get(message.obj).debugname??'');
    }
    boxAnswer(p:Player){
        const question=Component.getByName('macro_cube:question');
        if(!question||!p.isComponentVisible(question))return null;
        return solveBox(this.texts.get('macro_cube:question')??'', [1,2,3].map(i=>this.texts.get(`macro_cube:answer_box${i}`)??''),['center','side','top'].map(side=>this.objects.get(`macro_cube:${side}_shape_model`)??''));
    }
}
const buttons=new IfButtonHandler();
export function eventButton(p:Player,name:string){
    const component=Component.getByName(name);
    if(!p.isActive||p.loggingOut||p.delayed||p.protect||p.activeScript||!component||!p.isComponentVisible(component))return false;
    return buttons.handle(new IfButton(component.id),p);
}
export function eventContinue(p:Player,toolRecovery=false){
    if(p.loggingOut||p.delayed||p.activeScript?.execution!==ScriptState.PAUSEBUTTON)return false;
    const scripts=[p.activeScript.script,...p.activeScript.frames.slice(0,p.activeScript.fp).map(f=>f.script)];
    // Only advance event-related dialogues. Never acknowledge arbitrary human,
    // quest or activity interfaces just because a random event was detected.
    if(!scripts.some(s=>/macro_|xplamp/.test(s.fileName)||toolRecovery&&/(?:^|[/\\])(mining|fishing)\.rs2$/.test(s.fileName)))return false;
    return new ResumePauseButtonHandler().handle(new ResumePauseButton(),p);
}
