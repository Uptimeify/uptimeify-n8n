import type { INodeProperties } from 'n8n-workflow';
import { returnAllProperties } from '../../shared/descriptions';

const show = { resource: ['cveProduct'], operation: ['getAll'] };

export const cveProductDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['cveProduct'] } },
		options: [{ name: 'Get Many', value: 'getAll', action: 'Get many CVE products' }],
		default: 'getAll',
	},
	...returnAllProperties('cveProduct', 'getAll'),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: { show },
		options: [
			{
				displayName: 'Category',
				name: 'category',
				type: 'string',
				default: '',
				placeholder: 'e.g. runtime',
				description: 'For example runtime, webserver, database, cms, distribution',
			},
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				default: '',
				description: 'Product or vendor name',
			},
		],
	},
];
