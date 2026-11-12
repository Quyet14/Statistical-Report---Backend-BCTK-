"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BranchesService = void 0;
const common_1 = require("@nestjs/common");
let BranchesService = class BranchesService {
    findAll() {
        return [
            { id: 1, name: 'Chi nhánh Hà Nội' },
            { id: 2, name: 'Chi nhánh Đà Nẵng' },
        ];
    }
    findOne(id) {
        return { id, name: 'Chi nhánh sample' };
    }
    create(dto) {
        return { id: Date.now(), ...dto };
    }
    update(id, dto) {
        return { id, ...dto };
    }
};
exports.BranchesService = BranchesService;
exports.BranchesService = BranchesService = __decorate([
    (0, common_1.Injectable)()
], BranchesService);
//# sourceMappingURL=branches.service.js.map