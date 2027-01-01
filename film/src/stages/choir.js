// 对唱几间屋子排在一起。单独一个文件，免得和看台互相引用
import { stadium } from './bowl.js';
import { rooms } from './faces.js';
import { suite } from './room.js';

export const choir = suite(rooms, () => stadium.rooms().at(-1).exit);
