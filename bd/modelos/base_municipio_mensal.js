const { DataTypes } = require('sequelize');
const banco = require('../conexao');

const Base_municipio_mensal = banco.define('base_municipio_mensal', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    fmun_cod: { type: DataTypes.INTEGER, allowNull: false },
    fmun: { type: DataTypes.STRING(120), allowNull: false },
    ano: { type: DataTypes.SMALLINT, allowNull: false },
    mes: { type: DataTypes.SMALLINT, allowNull: false },
    regiao: { type: DataTypes.STRING(80), allowNull: false, defaultValue: '' },
    pop_munic: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    hom_doloso: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    lesao_corp_morte: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    latrocinio: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    cvli: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    hom_por_interv_policial: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    feminicidio: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    letalidade_violenta: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    tentat_hom: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    tentativa_feminicidio: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    lesao_corp_dolosa: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    estupro: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    hom_culposo: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    lesao_corp_culposa: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    total_roubos: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    total_furtos: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    apreensao_drogas: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    posse_drogas: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    trafico_drogas: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    apreensao_drogas_sem_autor: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    registro_ocorrencias: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    taxa_total_roubos: { type: DataTypes.DECIMAL(12, 4), allowNull: false, defaultValue: 0 },
    taxa_homicidios: { type: DataTypes.DECIMAL(12, 4), allowNull: false, defaultValue: 0 },
    taxa_total_furtos: { type: DataTypes.DECIMAL(12, 4), allowNull: false, defaultValue: 0 },
    taxa_feminicidio: { type: DataTypes.DECIMAL(12, 4), allowNull: false, defaultValue: 0 }
}, {
    tableName: 'base_municipio_mensal',
    timestamps: false,
    indexes: [
        { fields: ['fmun_cod'] },
        { fields: ['fmun'] },
        { fields: ['ano', 'mes'] }
    ]
});

module.exports = Base_municipio_mensal;
