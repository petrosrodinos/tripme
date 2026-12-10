import { Global, Module } from '@nestjs/common';
import { WikidataService } from './services/wikidata.service';
import { WikipediaService } from './services/wikipedia.service';

@Global()
@Module({ providers: [WikipediaService, WikidataService], exports: [WikipediaService, WikidataService] })
export class WikimediaIntegrationModule {}
