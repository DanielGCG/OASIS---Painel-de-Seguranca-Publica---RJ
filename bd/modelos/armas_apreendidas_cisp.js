const { DataTypes } = require('sequelize');
const banco = require('../conexao');

const Armas_apreendidas_cisp = banco.define('armas_apreendidas_cisp', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    cisp: { type: DataTypes.SMALLINT, allowNull: false },
    ano: { type: DataTypes.SMALLINT, allowNull: false },
    mes: { type: DataTypes.SMALLINT, allowNull: false },
    armas_de_fogo: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    armas_brancas: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    simulacros: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    total_armas: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }
}, {
    tableName: 'armas_apreendidas_cisp',
    timestamps: false,
    indexes: [
        { fields: ['cisp'] },
        { fields: ['ano', 'mes'] }
    ]
});

module.exports = Armas_apreendidas_cisp;
